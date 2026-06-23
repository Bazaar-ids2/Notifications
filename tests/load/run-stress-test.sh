#!/bin/bash
set -e

echo "=== 1. Starting Local Docker Dependencies ==="

# Check and recreate MongoDB using version 4.4 to avoid AVX instruction crash issues on Arch Linux
if [ "$(docker ps -a -q -f name=mongo-local)" ]; then
    echo "Stopping and removing existing mongo-local container..."
    docker rm -f mongo-local
fi
echo "Starting mongo-local container (MongoDB 4.4)..."
docker run -d --name mongo-local -p 27017:27017 mongo:4.4

# Start or run RabbitMQ
if [ "$(docker ps -a -q -f name=rabbit-local)" ]; then
    echo "Starting existing rabbit-local container..."
    docker start rabbit-local
else
    echo "Creating and starting rabbit-local container..."
    docker run -d --name rabbit-local -p 5672:5672 -p 15672:15672 rabbitmq:3-management
fi

echo "=== 2. Starting Notifications Service (Mock Mode) ==="
# Export env variables for background execution
export MOCK_SERVICES=true
export PORT=3001
export MONGO_URI=mongodb://localhost:27017/notifications
export AMQP_URL=amqp://localhost:5672
export UPSTASH_REDIS_REST_URL=mock
export UPSTASH_REDIS_REST_TOKEN=mock
export FIREBASE_SERVICE_ACCOUNT={}

# Launch NestJS in background
npm run dev > app-dev-load-test.log 2>&1 &
APP_PID=$!

# Register exit trap to kill NestJS app and Docker containers if script exits early (e.g. on Ctrl+C or failure)
cleanup_app() {
    echo ""
    echo "=== Cleaning up Notifications Service and Containers ==="
    # Kill the background npm wrapper process
    if ps -p $APP_PID > /dev/null; then
        kill -9 $APP_PID 2>/dev/null || true
    fi
    # Surgically kill any orphaned Node process still bound to port 3001
    npx kill-port 3001 2>/dev/null || true

    # Stop and remove the Docker containers
    echo "Stopping and removing docker containers..."
    docker stop mongo-local rabbit-local 2>/dev/null || true
    docker rm mongo-local rabbit-local 2>/dev/null || true
}
trap cleanup_app EXIT SIGINT SIGTERM

# Wait for service to be healthy
echo "Waiting for NestJS Notifications service to respond on port 3001..."
attempts=0
max_attempts=30
until curl -s http://localhost:3001/health > /dev/null; do
    sleep 2
    attempts=$((attempts+1))
    if [ $attempts -eq $max_attempts ]; then
        echo "Error: Application failed to start. Logs are in app-dev-load-test.log"
        exit 1
    fi
done
echo "Notifications service is healthy!"

echo "=== 3. Executing RabbitMQ Ingestion Stress Test ==="
TOTAL_MESSAGES=10000
TOTAL_MESSAGES=$TOTAL_MESSAGES node tests/load/publish-rabbitmq.js

echo "=== 4. Monitoring Ingestion & Consumption Rate ==="
# Helper function to extract processed notification count from Prometheus metrics
get_processed_count() {
    curl -s http://localhost:3001/metrics | grep "^notifications_total" | awk '{sum += $2} END {print sum+0}' || echo "0"
}

start_time=$(date +%s)
prev_count=0

while true; do
    sleep 1
    current_count=$(get_processed_count)
    elapsed=$(( $(date +%s) - start_time ))
    
    # Calculate throughput in the last window
    diff=$((current_count - prev_count))
    prev_count=$current_count
    
    echo "Consumed: $current_count / $TOTAL_MESSAGES messages (Elapsed: ${elapsed}s, Current rate: ${diff} msg/sec)"
    
    if [ $current_count -ge $TOTAL_MESSAGES ]; then
        echo "All messages consumed and processed!"
        break
    fi
    
    # Timeout fail-safe (e.g. 180 seconds for 10k messages with delays)
    if [ $elapsed -gt 180 ]; then
        echo "Warning: Timeout reached. Some messages might still be in the queue or failed."
        break
    fi
done

echo "=== 5. Executing Artillery HTTP Query Stress Test ==="
npx artillery run tests/load/stress-test-config.yml

echo "=== Stress test execution complete ==="

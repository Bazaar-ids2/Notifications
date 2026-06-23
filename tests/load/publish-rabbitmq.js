const amqp = require('amqplib');

const AMQP_URL = process.env.AMQP_URL || 'amqp://localhost:5672';
const QUEUE_NAME = 'notifications_queue';
const TOTAL_MESSAGES = parseInt(process.env.TOTAL_MESSAGES || '2000', 10);

async function run() {
  console.log(`Connecting to RabbitMQ at ${AMQP_URL}...`);
  const connection = await amqp.connect(AMQP_URL);
  const channel = await connection.createChannel();
  
  // Ensure the queue exists matching the NestJS configuration (durable: false)
  await channel.assertQueue(QUEUE_NAME, { durable: false });

  console.log(`Publishing ${TOTAL_MESSAGES} messages to '${QUEUE_NAME}'...`);
  
  const startTime = Date.now();
  
  // Keep track of some IDs to send duplicates
  const sentIds = [];

  for (let i = 1; i <= TOTAL_MESSAGES; i++) {
    // Generate a unique ID, but 10% of the time send a duplicate
    let id;
    const isDuplicate = Math.random() < 0.1 && sentIds.length > 0;
    
    if (isDuplicate) {
      id = sentIds[Math.floor(Math.random() * sentIds.length)];
    } else {
      id = `msg_uuid_${Date.now()}_${i}_${Math.random().toString(36).substring(2, 7)}`;
      sentIds.push(id);
      // Limit list size to prevent memory leaks
      if (sentIds.length > 100) sentIds.shift();
    }

    const payload = {
      id: id,
      userId: `user_${Math.floor(Math.random() * 1000) + 1000}`,
      title: isDuplicate ? "Duplicate Alert" : `Stock Alert ${i}`,
      body: `Notification details for load test run. Index: ${i}`,
      category: "low_stock",
      metadata: {
        index: i,
        timestamp: Date.now(),
      }
    };

    // Publish raw buffer containing JSON representation of the pattern
    channel.sendToQueue(QUEUE_NAME, Buffer.from(JSON.stringify(payload)));
  }

  const duration = (Date.now() - startTime) / 1000;
  console.log(`Successfully published ${TOTAL_MESSAGES} messages in ${duration.toFixed(2)} seconds (${(TOTAL_MESSAGES / duration).toFixed(0)} msg/sec).`);

  await channel.close();
  await connection.close();
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});

import { Test, TestingModule } from '@nestjs/testing';
import { HealthController } from '../src/health/health.controller';
import { HealthService } from '../src/health/health.service';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { HealthCheckService, MongooseHealthIndicator, MicroserviceHealthIndicator } from '@nestjs/terminus';
import { ConfigService } from '@nestjs/config';
import { REDIS_CLIENT } from '../src/redis/redis.module';
import { getToken } from '@willsoto/nestjs-prometheus';

describe('HealthController', () => {
  let controller: HealthController;
  let service: HealthService;

  const mockHealthService = {
    getHealth: vi.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        { provide: HealthService, useValue: mockHealthService },
      ],
    }).compile();

    controller = module.get<HealthController>(HealthController);
    service = module.get<HealthService>(HealthService);
  });

  it('should return health status', async () => {
    const result = { status: 'ok', timestamp: '2023-01-01T00:00:00.000Z' } as any;
    mockHealthService.getHealth.mockResolvedValue(result);

    const checkResult = await controller.check();
    expect(checkResult).toBe(result);
  });
});

describe('HealthService', () => {
  let service: HealthService;

  const mockHealthCheckService = {
    check: vi.fn(),
  };
  const mockMongooseHealthIndicator = {
    pingCheck: vi.fn(),
  };
  const mockMicroserviceHealthIndicator = {
    pingCheck: vi.fn(),
  };
  const mockConfigService = {
    get: vi.fn(),
  };
  const mockRedis = {
    ping: vi.fn(),
  };
  const mockGauge = {
    set: vi.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HealthService,
        { provide: HealthCheckService, useValue: mockHealthCheckService },
        { provide: MongooseHealthIndicator, useValue: mockMongooseHealthIndicator },
        { provide: MicroserviceHealthIndicator, useValue: mockMicroserviceHealthIndicator },
        { provide: ConfigService, useValue: mockConfigService },
        { provide: REDIS_CLIENT, useValue: mockRedis },
        { provide: getToken('service_health_status'), useValue: mockGauge },
      ],
    }).compile();

    service = module.get<HealthService>(HealthService);
  });

  it('should return health status with current timestamp', async () => {
    const expectedResult = { status: 'ok', timestamp: new Date().toISOString() } as any;
    mockHealthCheckService.check.mockResolvedValue(expectedResult);
    
    const result = await service.getHealth();
    expect(result.status).toBe('ok');
    expect(result.timestamp).toBeDefined();
  });
});

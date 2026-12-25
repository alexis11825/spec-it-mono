import { Test, TestingModule } from '@nestjs/testing';
import { HealthCheckService } from '@nestjs/terminus';
import { HealthCheckController, HEALTH_INDICATORS } from './health.controller';

describe('HealthCheckController', () => {
  let controller: HealthCheckController;
  let mockHealthCheckService: { check: jest.Mock };
  let mockIndicator: any;

  beforeEach(async () => {
    mockHealthCheckService = {
      check: jest.fn((checks) => Promise.all(checks.map(c => c()))),
    };

    mockIndicator = {
      isHealthy: jest.fn().mockResolvedValue({ db: { status: 'up' } }),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthCheckController],
      providers: [
        { provide: HealthCheckService, useValue: mockHealthCheckService },
        { provide: HEALTH_INDICATORS, useValue: [mockIndicator] },
      ],
    }).compile();

    controller = module.get<HealthCheckController>(HealthCheckController);
  });

  it('debería estar definido', () => {
    expect(controller).toBeDefined();
  });

  it('ejecuta check de liveness correctamente', async () => {
    const result = await controller.check();
    expect(result.status).toBe('ok');
    expect(mockHealthCheckService.check).not.toHaveBeenCalled();
    expect(mockIndicator.isHealthy).not.toHaveBeenCalled();
  });

  it('ejecuta check de readiness correctamente', async () => {
    await controller.readiness();
    expect(mockHealthCheckService.check).toHaveBeenCalled();
    expect(mockIndicator.isHealthy).toHaveBeenCalled();
  });

  it('maneja indicadores desconocidos devolviendo up', async () => {
    const unknownIndicator = {}; // Sin método isHealthy
    const module = await Test.createTestingModule({
      controllers: [HealthCheckController],
      providers: [
        { provide: HealthCheckService, useValue: mockHealthCheckService },
        { provide: HEALTH_INDICATORS, useValue: [unknownIndicator] },
      ],
    }).compile();
    
    const ctrl = module.get<HealthCheckController>(HealthCheckController);
    const result = await ctrl.readiness();
    expect(mockHealthCheckService.check).toHaveBeenCalled();
    expect(result).toEqual([{ unknown: { status: 'up' } }]);
  });
});
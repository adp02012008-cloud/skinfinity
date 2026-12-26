import { Test, TestingModule } from '@nestjs/testing';
import { DatabaseHealthService } from '../../database/database-health.service';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  let controller: HealthController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        {
          provide: DatabaseHealthService,
          useValue: {
            getHealth: () => ({ status: 'unconfigured', database: 'skinfinity_dev' }),
          },
        },
      ],
    }).compile();

    controller = module.get<HealthController>(HealthController);
  });

  it('returns ok status for skinfinity-api', () => {
    expect(controller.getHealth()).toEqual({
      status: 'ok',
      service: 'skinfinity-api',
    });
  });

  it('returns readiness status without leaking database credentials', () => {
    expect(controller.getReadiness()).toEqual({
      status: 'degraded',
      service: 'skinfinity-api',
      database: 'unconfigured',
    });
  });
});

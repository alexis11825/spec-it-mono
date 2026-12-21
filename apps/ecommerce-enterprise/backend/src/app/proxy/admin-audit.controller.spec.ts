import { Test, TestingModule } from '@nestjs/testing';
import { AdminAuditController } from './admin-audit.controller';
import { AuditService } from '../audit/audit.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Reflector } from '@nestjs/core';

describe('AdminAuditController', () => {
  let controller: AdminAuditController;
  let auditService: { buscar: jest.Mock };

  beforeEach(async () => {
    auditService = { buscar: jest.fn().mockResolvedValue([]) };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AdminAuditController],
      providers: [
        {
          provide: AuditService,
          useValue: auditService,
        },
        Reflector, // Necesario para que funcione el RolesGuard internamente
      ],
    })
      // Sobrescribimos los guards para evitar que bloqueen las peticiones en el test unitario
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<AdminAuditController>(AdminAuditController);
  });

  it('debe estar definido', () => {
    expect(controller).toBeDefined();
  });

  describe('buscar()', () => {
    it('debe delegar en auditService.buscar con los filtros vacíos', async () => {
      const resultadoEsperado = [{ id: 1, accion: 'LOGIN' }];
      auditService.buscar.mockResolvedValue(resultadoEsperado);

      const resultado = await controller.buscar();

      expect(auditService.buscar).toHaveBeenCalledWith({
        accion: undefined,
        resultado: undefined,
        usuarioId: undefined,
        desde: undefined,
        hasta: undefined,
        limit: undefined,
      });
      expect(resultado).toEqual(resultadoEsperado);
    });

    it('debe reenviar todos los filtros al servicio', async () => {
      await controller.buscar(
        '  invitar_usuario  ',
        'fallo',
        '7',
        '2026-01-01T00:00:00.000Z',
        '2026-02-01T23:59:59.999Z',
        '100',
      );

      expect(auditService.buscar).toHaveBeenCalledWith({
        accion: 'invitar_usuario',
        resultado: 'fallo',
        usuarioId: 7,
        desde: '2026-01-01T00:00:00.000Z',
        hasta: '2026-02-01T23:59:59.999Z',
        limit: 100,
      });
    });

    it('debe ignorar usuarioId y limit no numéricos', async () => {
      await controller.buscar(undefined, undefined, 'abc', undefined, undefined, 'muchos');

      expect(auditService.buscar).toHaveBeenCalledWith({
        accion: undefined,
        resultado: undefined,
        usuarioId: undefined,
        desde: undefined,
        hasta: undefined,
        limit: undefined,
      });
    });
  });
});
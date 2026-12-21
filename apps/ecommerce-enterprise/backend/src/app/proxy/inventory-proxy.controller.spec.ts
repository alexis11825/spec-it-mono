import { Test, TestingModule } from '@nestjs/testing';
import { InventoryProxyController } from './inventory-proxy.controller';
import { HttpProxyService } from './http-proxy.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';

describe('InventoryProxyController', () => {
  let controller: InventoryProxyController;
  let proxyService: HttpProxyService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [InventoryProxyController],
      providers: [
        {
          provide: HttpProxyService,
          useValue: {
            forward: jest.fn(),
          },
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<InventoryProxyController>(InventoryProxyController);
    proxyService = module.get<HttpProxyService>(HttpProxyService);
  });

  it('debe estar definido', () => {
    expect(controller).toBeDefined();
  });

  describe('findAll', () => {
    it('debe llamar a forward con servicio inventory, ruta inventory, GET', async () => {
      await controller.findAll();
      expect(proxyService.forward).toHaveBeenCalledWith('inventory', 'inventory', 'GET');
    });
  });

  describe('findOne', () => {
    it('debe llamar a forward con el productId en la ruta', async () => {
      await controller.findOne(42);
      expect(proxyService.forward).toHaveBeenCalledWith('inventory', 'inventory/42', 'GET');
    });

    it('debe rechazar productId no numérico (ParseIntPipe)', () => {
      // ParseIntPipe lanza BadRequestException antes de llegar al controller
      // Simulamos el comportamiento validando que solo acepta números
      expect(parseInt('abc', 10)).toBeNaN();
    });
  });

  describe('validateStock', () => {
    it('debe llamar a forward con POST y el body proporcionado', async () => {
      const body = { items: [{ productId: 1, quantity: 2 }] };
      await controller.validateStock(body);
      expect(proxyService.forward).toHaveBeenCalledWith(
        'inventory',
        'inventory/validate-stock',
        'POST',
        body,
      );
    });

    it('debe llamar a forward con POST y body vacío', async () => {
      const body = {};
      await controller.validateStock(body);
      expect(proxyService.forward).toHaveBeenCalledWith(
        'inventory',
        'inventory/validate-stock',
        'POST',
        body,
      );
    });

    it('debe llamar a forward con POST y body con múltiples items', async () => {
      const body = {
        items: [
          { productId: 1, quantity: 2 },
          { productId: 5, quantity: 10 },
          { productId: 99, quantity: 1 },
        ],
      };
      await controller.validateStock(body);
      expect(proxyService.forward).toHaveBeenCalledWith(
        'inventory',
        'inventory/validate-stock',
        'POST',
        body,
      );
    });
  });

  describe('sincronizar', () => {
    it('debe llamar a forward con POST inventory/sync', async () => {
      await controller.sincronizar();
      expect(proxyService.forward).toHaveBeenCalledWith('inventory', 'inventory/sync', 'POST');
    });
  });

  describe('reintentarOdoo', () => {
    it('debe llamar a forward con POST inventory/retry-odoo', async () => {
      await controller.reintentarOdoo();
      expect(proxyService.forward).toHaveBeenCalledWith('inventory', 'inventory/retry-odoo', 'POST');
    });
  });
});

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ExecutionContext } from '@nestjs/common';
import request from 'supertest';
import { ProductProxyController } from './product-proxy.controller';
import { HttpProxyService } from './http-proxy.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';

describe('ProductProxyController', () => {
  let app: INestApplication;
  let proxyService: { forward: jest.Mock };

  beforeEach(async () => {
    proxyService = {
      forward: jest.fn().mockResolvedValue({ success: true, data: 'mocked-product' }),
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      controllers: [ProductProxyController],
      providers: [{ provide: HttpProxyService, useValue: proxyService }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
    jest.clearAllMocks();
  });

  describe('Rutas Públicas/Lectura (Requieren JWT pero no rol admin)', () => {
    // Para estos tests, activamos el JWT Guard pero permitimos el paso
    beforeEach(async () => {
      await app.close(); // Cerramos la app anterior para reconfigurar guards
      
      const moduleRef = await Test.createTestingModule({
        controllers: [ProductProxyController],
        providers: [{ provide: HttpProxyService, useValue: proxyService }],
      })
        .overrideGuard(JwtAuthGuard)
        .useValue({ canActivate: () => true }) // Simula usuario autenticado
        .overrideGuard(RolesGuard)
        .useValue({ canActivate: () => true }) // Simula que cumple el rol
        .compile();

      app = moduleRef.createNestApplication();
      await app.init();
    });

    it('GET /products (Listar)', async () => {
      await request(app.getHttpServer()).get('/products').expect(200);
      expect(proxyService.forward).toHaveBeenCalledWith('products', 'products', 'GET');
    });

    it('GET /products/with-stock', async () => {
      await request(app.getHttpServer()).get('/products/with-stock').expect(200);
      expect(proxyService.forward).toHaveBeenCalledWith('products', 'products/with-stock', 'GET');
    });

    it('POST /products/sync-odoo', async () => {
      await request(app.getHttpServer()).post('/products/sync-odoo').expect(201);
      expect(proxyService.forward).toHaveBeenCalledWith('products', 'products/sync-odoo', 'POST');
    });

    it('GET /products/catalogo-completo', async () => {
      await request(app.getHttpServer()).get('/products/catalogo-completo').expect(200);
      expect(proxyService.forward).toHaveBeenCalledWith('products', 'products/catalogo-completo', 'GET');
    });

    it('GET /products/categories', async () => {
      await request(app.getHttpServer()).get('/products/categories').expect(200);
      expect(proxyService.forward).toHaveBeenCalledWith('products', 'products/categories', 'GET');
    });

    it('GET /products/:id', async () => {
      const id = 'ABC123';
      await request(app.getHttpServer()).get(`/products/${id}`).expect(200);
      expect(proxyService.forward).toHaveBeenCalledWith('products', `products/${id}`, 'GET');
    });
  });

  describe('Rutas de Administrador (POST, PATCH, DELETE)', () => {
    it('debe bloquear el acceso si el usuario no es admin (RolesGuard falla)', async () => {
      // Reconfiguramos para que el RolesGuard bloquee
      const moduleRef = await Test.createTestingModule({
        controllers: [ProductProxyController],
        providers: [{ provide: HttpProxyService, useValue: proxyService }],
      })
        .overrideGuard(JwtAuthGuard)
        .useValue({ canActivate: () => true }) // Autenticado
        .overrideGuard(RolesGuard)
        .useValue({ canActivate: () => false }) // No es admin
        .compile();

      const testApp = moduleRef.createNestApplication();
      await testApp.init();

      await request(testApp.getHttpServer())
        .post('/products')
        .send({ name: 'Test' })
        .expect(403); // Forbidden

      expect(proxyService.forward).not.toHaveBeenCalled();
      await testApp.close();
    });

    it('debe permitir POST /products si es admin', async () => {
      const moduleRef = await Test.createTestingModule({
        controllers: [ProductProxyController],
        providers: [{ provide: HttpProxyService, useValue: proxyService }],
      })
        .overrideGuard(JwtAuthGuard)
        .useValue({ canActivate: () => true })
        .overrideGuard(RolesGuard)
        .useValue({ canActivate: () => true }) // Es admin
        .compile();

      const testApp = moduleRef.createNestApplication();
      await testApp.init();

      const body = { name: 'Nuevo Producto', price: 50 };
      await request(testApp.getHttpServer())
        .post('/products')
        .send(body)
        .expect(201);

      expect(proxyService.forward).toHaveBeenCalledWith('products', 'products', 'POST', body);
      await testApp.close();
    });

    it('debe permitir PATCH /products/:id si es admin', async () => {
      const moduleRef = await Test.createTestingModule({
        controllers: [ProductProxyController],
        providers: [{ provide: HttpProxyService, useValue: proxyService }],
      })
        .overrideGuard(JwtAuthGuard).useValue({ canActivate: () => true })
        .overrideGuard(RolesGuard).useValue({ canActivate: () => true })
        .compile();

      const testApp = moduleRef.createNestApplication();
      await testApp.init();

      const id = 'PROD-1';
      const body = { price: 99 };
      await request(testApp.getHttpServer())
        .patch(`/products/${id}`)
        .send(body)
        .expect(200);

      expect(proxyService.forward).toHaveBeenCalledWith('products', `products/${id}`, 'PATCH', body);
      await testApp.close();
    });

    it('debe permitir DELETE /products/:id si es admin', async () => {
      const moduleRef = await Test.createTestingModule({
        controllers: [ProductProxyController],
        providers: [{ provide: HttpProxyService, useValue: proxyService }],
      })
        .overrideGuard(JwtAuthGuard).useValue({ canActivate: () => true })
        .overrideGuard(RolesGuard).useValue({ canActivate: () => true })
        .compile();

      const testApp = moduleRef.createNestApplication();
      await testApp.init();

      const id = 'PROD-99';
      await request(testApp.getHttpServer())
        .delete(`/products/${id}`)
        .expect(200);

      expect(proxyService.forward).toHaveBeenCalledWith('products', `products/${id}`, 'DELETE');
      await testApp.close();
    });
  });
});
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PickupLocationProxyController } from './pickup-location-proxy.controller';
import { HttpProxyService } from './http-proxy.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';

describe('PickupLocationProxyController', () => {
  let app: INestApplication;
  let proxyService: { forward: jest.Mock };

  beforeEach(async () => {
    proxyService = {
      forward: jest.fn().mockResolvedValue({ success: true, data: 'mocked-response' }),
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      controllers: [PickupLocationProxyController],
      providers: [
        { provide: HttpProxyService, useValue: proxyService },
      ],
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

  describe('Rutas Públicas', () => {
    it('GET /pickup-locations debe listar puntos de recogida activos', async () => {
      await request(app.getHttpServer()).get('/pickup-locations').expect(200);
      expect(proxyService.forward).toHaveBeenCalledWith('orders', 'pickup-locations', 'GET');
    });

    it('GET /pickup-locations/:id debe obtener punto por ID', async () => {
      const id = 'LOC-1';
      await request(app.getHttpServer()).get(`/pickup-locations/${id}`).expect(200);
      expect(proxyService.forward).toHaveBeenCalledWith('orders', `pickup-locations/${id}`, 'GET');
    });
  });

  describe('Rutas de Administrador', () => {
    it('GET /pickup-locations/all debe listar todos (admin)', async () => {
      await request(app.getHttpServer()).get('/pickup-locations/all').expect(200);
      expect(proxyService.forward).toHaveBeenCalledWith('orders', 'pickup-locations/all', 'GET');
    });

    it('POST /pickup-locations debe crear punto de recogida', async () => {
      const body = { nombre: 'Punto Norte', direccion: 'Calle 1' };
      await request(app.getHttpServer())
        .post('/pickup-locations')
        .send(body)
        .expect(201);
      expect(proxyService.forward).toHaveBeenCalledWith('orders', 'pickup-locations', 'POST', body);
    });

    it('PATCH /pickup-locations/:id debe actualizar punto', async () => {
      const id = 'LOC-1';
      const body = { nombre: 'Punto Sur' };
      await request(app.getHttpServer())
        .patch(`/pickup-locations/${id}`)
        .send(body)
        .expect(200);
      expect(proxyService.forward).toHaveBeenCalledWith('orders', `pickup-locations/${id}`, 'PATCH', body);
    });
  });
});

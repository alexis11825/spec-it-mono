import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from './app.module';

const TEST_PASSWORD = process.env.SEED_USER_PASSWORD || 'TestPass123!';

describe('Flujo de integración del Gateway (e2e)', () => {
  let app: INestApplication;
  let accessToken: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  // 1. Registro
  it('POST /api/v1/auth/register — registrar usuario', () => {
    return request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ nombre: 'Test User', email: `test_${Date.now()}@tienda.com`, password: TEST_PASSWORD })
      .expect(201)
      .expect((res) => {
        expect(res.body.access_token).toBeDefined();
        expect(res.body.refresh_token).toBeDefined();
        expect(res.body.usuario.email).toBeDefined();
      });
  });

  // 2. Login
  it('POST /api/v1/auth/login — iniciar sesión', () => {
    return request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'admin@tienda.com', password: TEST_PASSWORD })
      .expect(201)
      .expect((res) => {
        expect(res.body.access_token).toBeDefined();
        accessToken = res.body.access_token;
      });
  });

  // 3. Login con credenciales inválidas
  it('POST /api/v1/auth/login — credenciales inválidas (401)', () => {
    return request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'admin@tienda.com', password: 'wrong' })
      .expect(401);
  });

  // 4. Login con DTO inválido
  it('POST /api/v1/auth/login — validación de DTO', () => {
    return request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'no-es-email', password: '12' })
      .expect(400);
  });

  // 5. Perfil autenticado
  it('GET /api/v1/auth/profile — obtener perfil', () => {
    return request(app.getHttpServer())
      .get('/api/v1/auth/profile')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200)
      .expect((res) => {
        expect(res.body.email).toBe('admin@tienda.com');
      });
  });

  // 6. Perfil sin token
  it('GET /api/v1/auth/profile — sin token (401)', () => {
    return request(app.getHttpServer())
      .get('/api/v1/auth/profile')
      .expect(401);
  });

  // 7. Health check
  it('GET /api/v1/health — verificar estado', () => {
    return request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(200)
      .expect((res) => {
        expect(res.body.status).toBe('ok');
      });
  });

  // 8. Logout
  it('POST /api/v1/auth/logout — cerrar sesión', () => {
    return request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(201);
  });

  // 9. Token revocado después de logout
  it('GET /api/v1/auth/profile — token revocado (401)', () => {
    return request(app.getHttpServer())
      .get('/api/v1/auth/profile')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(401);
  });
});

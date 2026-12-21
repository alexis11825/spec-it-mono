import axios from 'axios';

const BASE_URL = process.env.PAYMENT_SERVICE_URL || 'http://localhost:3003';

const describeE2E = process.env.RUN_E2E ? describe : describe.skip;

describeE2E('Payment Service E2E', () => {
  it('debe retornar estado del payment-service', async () => {
    const res = await axios.get(`${BASE_URL}/api/payments/status`);
    expect(res.status).toBe(200);
    expect(res.data).toEqual({ message: 'Servicio de pagos activo' });
  });
});

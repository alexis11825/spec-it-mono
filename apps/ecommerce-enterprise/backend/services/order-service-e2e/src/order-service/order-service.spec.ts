import axios from 'axios';

const BASE_URL = process.env.ORDER_SERVICE_URL || 'http://localhost:3002';

const describeE2E = process.env.RUN_E2E ? describe : describe.skip;

describeE2E('Order Service E2E', () => {
  it('debe retornar un mensaje del order-service', async () => {
    const res = await axios.get(`${BASE_URL}/health`);
    expect(res.status).toBe(200);
  });
});

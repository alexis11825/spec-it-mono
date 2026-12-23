import axios from 'axios';

const BASE_URL = process.env.PRODUCT_SERVICE_URL || 'http://localhost:3001';

const describeE2E = process.env.RUN_E2E ? describe : describe.skip;

describeE2E('Product Service E2E', () => {
  it('debe retornar un mensaje del product-service', async () => {
    const res = await axios.get(`${BASE_URL}/health`);
    expect(res.status).toBe(200);
  });
});

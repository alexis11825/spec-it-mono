import axios from 'axios';

const BASE_URL = process.env.INVENTORY_SERVICE_URL || 'http://localhost:3004';

const describeE2E = process.env.RUN_E2E ? describe : describe.skip;

describeE2E('Inventory Service E2E', () => {
  it('debe retornar un mensaje del inventory-service', async () => {
    const res = await axios.get(`${BASE_URL}/health`);
    expect(res.status).toBe(200);
  });
});

import axios from 'axios';

const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:3000';

describe('GET /api/v1', () => {
  it('should return a message', async () => {
    const res = await axios.get(`${BASE_URL}/api/v1`);

    expect(res.status).toBe(200);
    expect(res.data).toEqual({ message: 'Hello API' });
  });
});

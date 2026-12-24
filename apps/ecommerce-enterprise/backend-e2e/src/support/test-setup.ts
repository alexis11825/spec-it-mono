import axios from 'axios';
import { UserAwareThrottlerGuard } from '../../../backend/src/app/common/user-aware-throttler.guard';

// El rate limit de 3 req/s por IP estorba a las secuencias e2e; se desactiva
// solo en el entorno de pruebas (los specs de throttling tienen sus propios tests).
UserAwareThrottlerGuard.prototype.canActivate = async () => true;

module.exports = async function () {
  // Configure axios for tests to use.
  const host = process.env.HOST ?? 'localhost';
  const port = process.env.PORT ?? '3000';
  axios.defaults.baseURL = `http://${host}:${port}`;
};

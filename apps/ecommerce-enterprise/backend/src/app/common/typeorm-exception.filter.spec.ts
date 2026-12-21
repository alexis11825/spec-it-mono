// typeorm-exception.filter.spec.ts
import { TypeOrmExceptionFilter } from './typeorm-exception.filter';

describe('TypeOrmExceptionFilter', () => {
  it('debería reexportar TypeOrmExceptionFilter desde @project/db', () => {
    // Este test simplemente verifica que la importación/reexportación funciona
    expect(TypeOrmExceptionFilter).toBeDefined();
  });
});
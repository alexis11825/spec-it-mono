// Common interfaces (frontend y backend)
export * from './lib/common-interfaces/user.interface';
export * from './lib/common-interfaces/role.interface';
export * from './lib/common-interfaces/dashboard.interface';
export * from './lib/common-interfaces/permission.interface';
export * from './lib/common-interfaces/auth.interface';

// Backend DTOs with validation decorators
export * from './lib/backend-dtos/user.dto';
export * from './lib/backend-dtos/role.dto';
export * from './lib/backend-dtos/auth.dto';
export * from './lib/backend-dtos/password-strength.decorator';

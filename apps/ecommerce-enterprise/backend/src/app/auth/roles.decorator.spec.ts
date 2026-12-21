import { Reflector } from '@nestjs/core';
import { Roles, ROLES_KEY } from './roles.decorator';

describe('Roles decorator', () => {
  it('debe establecer metadata ROLES_KEY con un rol', () => {
    const reflector = new Reflector();

    class TestController {
      @Roles('admin')
      adminEndpoint() {
        return undefined;
      }
    }

    const metadata = reflector.get(ROLES_KEY, TestController.prototype.adminEndpoint);
    expect(metadata).toEqual(['admin']);
  });

  it('debe establecer metadata ROLES_KEY con múltiples roles', () => {
    const reflector = new Reflector();

    class TestController {
      @Roles('admin', 'manager')
      multiRoleEndpoint() {
        return undefined;
      }
    }

    const metadata = reflector.get(ROLES_KEY, TestController.prototype.multiRoleEndpoint);
    expect(metadata).toEqual(['admin', 'manager']);
  });

  it('debe retornar undefined si el método no tiene @Roles()', () => {
    const reflector = new Reflector();

    class TestController {
      noRoleEndpoint() {
        return undefined;
      }
    }

    const metadata = reflector.get(ROLES_KEY, TestController.prototype.noRoleEndpoint);
    expect(metadata).toBeUndefined();
  });

  it('ROLES_KEY debe tener el valor "roles"', () => {
    expect(ROLES_KEY).toBe('roles');
  });

  it('debe funcionar a nivel de clase', () => {
    const reflector = new Reflector();

    @Roles('admin')
    class AdminController {}

    const metadata = reflector.get(ROLES_KEY, AdminController);
    expect(metadata).toEqual(['admin']);
  });
});

import { Reflector } from '@nestjs/core';
import { Public, IS_PUBLIC_KEY } from './public.decorator';

describe('Public decorator', () => {
  it('debe establecer metadata IS_PUBLIC_KEY en true', () => {
    const reflector = new Reflector();

    class TestController {
      @Public()
      publicEndpoint() {
        return undefined;
      }
    }

    const metadata = reflector.get(IS_PUBLIC_KEY, TestController.prototype.publicEndpoint);
    expect(metadata).toBe(true);
  });

  it('debe retornar undefined si el método no tiene @Public()', () => {
    const reflector = new Reflector();

    class TestController {
      privateEndpoint() {
        return undefined;
      }
    }

    const metadata = reflector.get(IS_PUBLIC_KEY, TestController.prototype.privateEndpoint);
    expect(metadata).toBeUndefined();
  });

  it('IS_PUBLIC_KEY debe tener el valor "isPublic"', () => {
    expect(IS_PUBLIC_KEY).toBe('isPublic');
  });
});

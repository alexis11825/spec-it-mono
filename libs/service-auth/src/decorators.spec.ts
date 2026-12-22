import { IS_PUBLIC_KEY, Public } from './public.decorator';
import { ROLES_KEY, Roles } from './roles.decorator';

describe('Decoradores de autorización de servicio', () => {
  class ControladorDePrueba {
    @Public()
    webhook() {}

    @Roles('admin', 'gestor_tienda')
    panel() {}
  }

  it('@Public marca el handler con metadata isPublic=true', () => {
    const handler = ControladorDePrueba.prototype.webhook;
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, handler)).toBe(true);
  });

  it('@Roles guarda la lista de roles permitidos en la metadata', () => {
    const handler = ControladorDePrueba.prototype.panel;
    expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual(['admin', 'gestor_tienda']);
  });

  it('@Roles sin argumentos guarda una lista vacía', () => {
    class OtroControlador {
      @Roles()
      ruta() {}
    }
    expect(Reflect.getMetadata(ROLES_KEY, OtroControlador.prototype.ruta)).toEqual([]);
  });
});

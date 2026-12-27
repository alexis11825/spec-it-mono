import { ContabilidadController } from './contabilidad.controller';

describe('ContabilidadController', () => {
  let servicio: any;
  let controller: ContabilidadController;

  beforeEach(() => {
    servicio = {
      listarPorOrden: jest.fn().mockResolvedValue([{ id: 1, tipo: 'factura_venta' }]),
      reintentar: jest.fn().mockResolvedValue({ id: 1, estado: 'sincronizado' }),
    };
    controller = new ContabilidadController(servicio);
  });

  it('listar() delega en el servicio con el id numérico de la orden', async () => {
    const resultado = await controller.listar('42');
    expect(servicio.listarPorOrden).toHaveBeenCalledWith(42);
    expect(resultado).toEqual([{ id: 1, tipo: 'factura_venta' }]);
  });

  it('reintentar() delega en el servicio con orden y comprobante numéricos', async () => {
    const resultado = await controller.reintentar('42', '7');
    expect(servicio.reintentar).toHaveBeenCalledWith(42, 7);
    expect(resultado).toEqual({ id: 1, estado: 'sincronizado' });
  });
});

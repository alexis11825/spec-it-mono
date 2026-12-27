import { ContabilidadResumenController } from './contabilidad-resumen.controller';

describe('ContabilidadResumenController', () => {
  it('resumen() delega en el servicio', async () => {
    const servicio = { resumen: jest.fn().mockResolvedValue({ ordenesPagadas: 3 }) };
    const controller = new ContabilidadResumenController(servicio as any);

    const resultado = await controller.resumen();

    expect(servicio.resumen).toHaveBeenCalled();
    expect(resultado).toEqual({ ordenesPagadas: 3 });
  });
});

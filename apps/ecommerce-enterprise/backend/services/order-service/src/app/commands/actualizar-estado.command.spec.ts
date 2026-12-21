import { ActualizarEstadoCommand } from './actualizar-estado.command';

describe('ActualizarEstadoCommand', () => {
  it('debería crearse correctamente con el ordenId y el estado', () => {
    const ordenId = 123;
    const nuevoEstado = 'paid';
    
    const command = new ActualizarEstadoCommand(ordenId, nuevoEstado);

    expect(command).toBeDefined();
    expect(command.ordenId).toBe(ordenId);
    expect(command.nuevoEstado).toBe(nuevoEstado);
  });

  it('debería permitir todos los estados válidos definidos en el tipo', () => {
    const estadosValidos = ['draft', 'confirmed', 'paid', 'cancelled'] as const;

    estadosValidos.forEach((estado) => {
      const command = new ActualizarEstadoCommand(1, estado);
      expect(command.nuevoEstado).toBe(estado);
    });
  });

  it('debería mantener las propiedades como solo lectura (readonly) en compilación TS', () => {
    const command = new ActualizarEstadoCommand(1, 'draft');
    // readonly es enforcement de TypeScript en tiempo de compilación, no runtime.
    expect(command.ordenId).toBe(1);
    expect(command.nuevoEstado).toBe('draft');
  });
});
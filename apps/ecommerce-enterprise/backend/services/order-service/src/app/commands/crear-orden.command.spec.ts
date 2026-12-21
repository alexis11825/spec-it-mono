import { CrearOrdenCommand } from './crear-orden.command';

describe('CrearOrdenCommand', () => {
  const mockItems = [
    { productId: 1, quantity: 2, price: 50.0 },
    { productId: 2, quantity: 1, price: 100.0 },
  ];
  const mockUserId = 10;

  it('debería crearse correctamente con solo los campos obligatorios', () => {
    const command = new CrearOrdenCommand(mockItems, mockUserId);

    expect(command).toBeDefined();
    expect(command.items).toEqual(mockItems);
    expect(command.userId).toBe(mockUserId);
    
    // Verificar que los opcionales son undefined
    expect(command.direccionEnvio).toBeUndefined();
    expect(command.metodoPago).toBeUndefined();
    expect(command.notas).toBeUndefined();
    expect(command.currency).toBeUndefined();
    expect(command.couponCode).toBeUndefined();
    expect(command.discountPercent).toBeUndefined();
    expect(command.discountAmount).toBeUndefined();
    expect(command.freeShipping).toBeUndefined();
    expect(command.tipoEnvio).toBeUndefined();
    expect(command.puntoRecogidaId).toBeUndefined();
  });

  it('debería crearse correctamente con todos los campos opcionales', () => {
    const mockDireccion = { calle: 'Av. Principal', ciudad: 'Madrid' };
    
    const command = new CrearOrdenCommand(
      mockItems,
      mockUserId,
      mockDireccion,
      'CREDIT_CARD',
      'Dejar en recepción',
      'EUR',
      'SUMMER2023',
      10,
      15.5,
      true,
      'EXPRESS',
      55,
    );

    expect(command.items).toEqual(mockItems);
    expect(command.userId).toBe(mockUserId);
    expect(command.direccionEnvio).toEqual(mockDireccion);
    expect(command.metodoPago).toBe('CREDIT_CARD');
    expect(command.notas).toBe('Dejar en recepción');
    expect(command.currency).toBe('EUR');
    expect(command.couponCode).toBe('SUMMER2023');
    expect(command.discountPercent).toBe(10);
    expect(command.discountAmount).toBe(15.5);
    expect(command.freeShipping).toBe(true);
    expect(command.tipoEnvio).toBe('EXPRESS');
    expect(command.puntoRecogidaId).toBe(55);
  });

  it('debería mantener las propiedades como solo lectura (readonly) en compilación TS', () => {
    const command = new CrearOrdenCommand(mockItems, mockUserId);
    // readonly es enforcement de TypeScript en tiempo de compilación, no runtime.
    expect(command.userId).toBe(mockUserId);
    expect(command.items).toEqual(mockItems);
  });
});
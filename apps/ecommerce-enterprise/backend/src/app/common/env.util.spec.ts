import { getRequiredEnv } from './env.util';

describe('getRequiredEnv', () => {
  const TEST_KEY = 'MY_TEST_VAR';
  let originalValue: string | undefined;

  beforeEach(() => {
    // Guardamos el valor original antes de cada test (por si ya existía en el entorno)
    originalValue = process.env[TEST_KEY];
  });

  afterEach(() => {
    // Restauramos el entorno a su estado original después de cada test
    if (originalValue === undefined) {
      delete process.env[TEST_KEY];
    } else {
      process.env[TEST_KEY] = originalValue;
    }
  });

  it('debe estar definido', () => {
    expect(getRequiredEnv).toBeDefined();
  });

  it('debe retornar el valor de la variable de entorno cuando está definida', () => {
    // Arrange
    process.env[TEST_KEY] = 'mi-valor-secreto';

    // Act
    const result = getRequiredEnv(TEST_KEY);

    // Assert
    expect(result).toBe('mi-valor-secreto');
  });

  it('debe lanzar un Error si la variable de entorno no está definida', () => {
    // Arrange
    // Nos aseguramos de que la variable no exista
    delete process.env[TEST_KEY];

    // Act & Assert
    expect(() => getRequiredEnv(TEST_KEY)).toThrow(Error);
  });

  it('debe lanzar un Error con el mensaje correcto incluyendo el nombre de la clave', () => {
    // Arrange
    delete process.env[TEST_KEY];

    // Act & Assert
    // Comprobamos que el mensaje de error incluye el nombre de la variable
    expect(() => getRequiredEnv(TEST_KEY)).toThrow(
      `${TEST_KEY} no está configurada en el entorno`
    );
  });

  it('debe lanzar un Error si la variable de entorno es un string vacío', () => {
    // Arrange
    // process.env convierte los valores a strings, un string vacío es falsy
    process.env[TEST_KEY] = '';

    // Act & Assert
    expect(() => getRequiredEnv(TEST_KEY)).toThrow(
      `${TEST_KEY} no está configurada en el entorno`
    );
  });
});
import { IsStrongPassword } from './strong-password';
import { IsString, validate } from 'class-validator';

class TestDto {
  @IsString()
  @IsStrongPassword()
  password!: string;
}

async function validatePassword(password: string) {
  const dto = new TestDto();
  dto.password = password;
  const errors = await validate(dto);
  return errors.filter(e => e.property === 'password');
}

describe('IsStrongPassword', () => {
  it('debe rechazar contraseñas menores a 8 caracteres', async () => {
    const errors = await validatePassword('A1!ab');
    expect(errors.length).toBeGreaterThan(0);
  });

  it('debe rechazar contraseñas sin mayúscula', async () => {
    const errors = await validatePassword('abcdefg1!');
    expect(errors.length).toBeGreaterThan(0);
  });

  it('debe rechazar contraseñas sin minúscula', async () => {
    const errors = await validatePassword('ABCDEFG1!');
    expect(errors.length).toBeGreaterThan(0);
  });

  it('debe rechazar contraseñas sin número', async () => {
    const errors = await validatePassword('Abcdefg!');
    expect(errors.length).toBeGreaterThan(0);
  });

  it('debe rechazar contraseñas sin carácter especial', async () => {
    const errors = await validatePassword('Abcdefg1');
    expect(errors.length).toBeGreaterThan(0);
  });

  it('debe aceptar contraseñas que cumplen todos los requisitos', async () => {
    const errors = await validatePassword('Abcdef1!');
    expect(errors.length).toBe(0);
  });

  it('debe aceptar contraseñas con diversos caracteres especiales', async () => {
    for (const pwd of ['Abcdef1@', 'Abcdef1#', 'Abcdef1$', 'Abcdef1%']) {
      const errors = await validatePassword(pwd);
      expect(errors.length).toBe(0);
    }
  });
});

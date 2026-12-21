/**
 * Lee una variable de entorno obligatoria.
 * Lanza Error al importar si la variable no está definida,
 * garantizando que la aplicación no arranque con configuración incompleta.
 */
export function getRequiredEnv(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`${key} no está configurada en el entorno`);
  }
  return value;
}

import { AppError } from '../errors/app-error';

/**
 * Funciones auxiliares de validación reutilizables en todo el proyecto.
 * Centraliza la lógica de validación de identificadores y otros campos críticos.
 */

/**
 * Valida que un ID sea un número entero positivo.
 * Lanza AppError si la validación falla.
 */
export function validarId(id: unknown, nombreRecurso = 'recurso'): number {
  const num = Number(id);
  if (!Number.isInteger(num) || num <= 0) {
    throw new AppError(`ID de ${nombreRecurso} inválido: ${id}`, 400);
  }
  return num;
}

/** Valida que un ID de producto sea un número entero positivo. */
export function validarIdProducto(id: unknown): number {
  return validarId(id, 'producto');
}

/** Valida que un ID de orden sea un número entero positivo. */
export function validarIdOrden(id: unknown): number {
  return validarId(id, 'orden');
}

/** Valida que un string no esté vacío. */
export function validarStringNoVacio(valor: unknown, nombreCampo: string): string {
  if (typeof valor !== 'string' || valor.trim().length === 0) {
    throw new AppError(`El campo "${nombreCampo}" no puede estar vacío`, 400);
  }
  return valor.trim();
}

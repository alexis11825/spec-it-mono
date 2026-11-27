/**
 * Representa un mensaje pendiente de ser publicado en el outbox.
 */
export interface OutboxMensaje {
  id: string;
  canal: string;
  payload: string;
  creadoEn: Date;
  publicado: boolean;
  publicadoEn?: Date;
  deadLettered: boolean;
  deadLetteredEn?: Date | null;
  intentos: number;
  ultimoError?: string | null;
}

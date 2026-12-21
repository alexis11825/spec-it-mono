import { TranslationService } from '../../core/i18n';
import { ORDER_STATUSES, type OrderStatus } from '@project/contracts';

const ESTADOS_CONOCIDOS: readonly string[] = ORDER_STATUSES;

function esEstadoConocido(valor: string): valor is OrderStatus {
  return ESTADOS_CONOCIDOS.includes(valor);
}

/**
 * Traduce el estado de la orden del inglés al español.
 */
export function estadoEnEspanol(estado: string, t?: TranslationService): string {
  const keyMap: Partial<Record<OrderStatus, string>> = {
    draft: 'orderStatus.draft',
    confirmed: 'orderStatus.confirmed',
    pending_verification: 'orderStatus.pending_verification',
    paid: 'orderStatus.paid',
    shipped: 'orderStatus.shipped',
    delivered: 'orderStatus.delivered',
    cancelled: 'orderStatus.cancelled',
  };
  const key = esEstadoConocido(estado) ? keyMap[estado] : undefined;
  if (key && t) return t.translate(key);
  const fallback: Partial<Record<OrderStatus, string>> = {
    draft: 'Borrador',
    confirmed: 'Confirmada',
    pending_verification: 'Pendiente de verificación',
    paid: 'Pagada',
    shipped: 'Enviada',
    delivered: 'Entregada',
    cancelled: 'Cancelada',
  };
  return (esEstadoConocido(estado) ? fallback[estado] : undefined) ?? estado;
}

export type BadgeVariant = 'success' | 'warning' | 'error' | 'info' | 'default';

export function colorBadge(estado: string): BadgeVariant {
  const mapa: Partial<Record<OrderStatus, BadgeVariant>> = {
    draft: 'warning',
    confirmed: 'info',
    pending_verification: 'warning',
    paid: 'success',
    shipped: 'info',
    delivered: 'success',
    cancelled: 'error',
  };
  return (esEstadoConocido(estado) ? mapa[estado] : undefined) ?? 'default';
}

/** Pasos del timeline de una orden, en orden de progreso. */
export const TIMELINE_STEPS = [
  { key: 'draft', label: 'Creada', labelKey: 'orderStatus.timeline.created', icon: '📝' },
  { key: 'confirmed', label: 'Confirmada', labelKey: 'orderStatus.timeline.confirmed', icon: '✅' },
  { key: 'pending_verification', label: 'Verificación', labelKey: 'orderStatus.timeline.verification', icon: '⏳' },
  { key: 'paid', label: 'Pagada', labelKey: 'orderStatus.timeline.paid', icon: '💰' },
  { key: 'shipped', label: 'Enviada', labelKey: 'orderStatus.timeline.shipped', icon: '🚚' },
  { key: 'delivered', label: 'Entregada', labelKey: 'orderStatus.timeline.delivered', icon: '📦' },
] as const;

export type TimelineStep = (typeof TIMELINE_STEPS)[number];

/** Resuelve las etiquetas del timeline usando TranslationService. */
export function resolveTimelineLabels(t: TranslationService): { key: string; label: string; icon: string }[] {
  return TIMELINE_STEPS.map(step => ({
    key: step.key,
    label: t.translate(step.labelKey),
    icon: step.icon,
  }));
}

/** Índice del step dentro del timeline. Cancelada = -1. */
export function indiceTimeline(estado: string): number {
  if (estado === 'cancelled') return -1;
  return TIMELINE_STEPS.findIndex(s => s.key === estado);
}

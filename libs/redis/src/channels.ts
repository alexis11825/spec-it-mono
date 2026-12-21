/**
 * Registro centralizado de canales Redis para comunicación entre microservicios.
 * Una sola fuente de verdad — evita typos silenciosos que rompen el flujo de eventos.
 */
export const EventChannels = {
  ORDER_CREATED: 'order.created',
  ORDER_CANCELLED: 'order.cancelled',
  ORDER_PAID: 'order.paid',
  ORDER_SHIPPED: 'order.shipped',
  ORDER_DELIVERED: 'order.delivered',
  ORDER_REFUNDED: 'order.refunded',
  PAYMENT_CREATED: 'payment.created',
  PAYMENT_COMPLETED: 'payment.completed',
  PAYMENT_REFUNDED: 'payment.refunded',
  INVENTORY_RESERVED: 'inventory.reserved',
  INVENTORY_FAILED: 'inventory.failed',
  PAYMENT_FAILED: 'payment.failed',
  USER_REGISTERED: 'user.registered',
  USER_INVITED: 'user.invited',
} as const;

export type EventChannel = (typeof EventChannels)[keyof typeof EventChannels];

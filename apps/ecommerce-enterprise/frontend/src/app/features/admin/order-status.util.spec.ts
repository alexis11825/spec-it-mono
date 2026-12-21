import {
  ORDER_STATUS_COLORS,
  ORDER_STATUS_KEYS,
  puedeReactivar,
  transicionesPermitidas,
} from './order-status.util';

describe('order-status.util', () => {
  it('debe etiquetar el estado legacy pending', () => {
    expect(ORDER_STATUS_KEYS['pending']).toBe('admin.order.status.pending');
    expect(ORDER_STATUS_COLORS['pending']).toContain('amber');
  });

  it('puedeReactivar debe incluir estados atascados y cancelados', () => {
    expect(puedeReactivar('pending')).toBe(true);
    expect(puedeReactivar('pending_verification')).toBe(true);
    expect(puedeReactivar('confirmed')).toBe(true);
    expect(puedeReactivar('cancelled')).toBe(true);
  });

  it('puedeReactivar debe excluir estados ya pagados o terminales', () => {
    expect(puedeReactivar('paid')).toBe(false);
    expect(puedeReactivar('shipped')).toBe(false);
    expect(puedeReactivar('delivered')).toBe(false);
    expect(puedeReactivar('refunded')).toBe(false);
  });

  it('pending no debe ofrecer transiciones manuales (solo Reactivar)', () => {
    expect(transicionesPermitidas('pending')).toEqual([]);
  });
});
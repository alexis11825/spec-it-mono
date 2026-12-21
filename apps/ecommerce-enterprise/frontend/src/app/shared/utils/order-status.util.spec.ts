import { estadoEnEspanol, colorBadge, indiceTimeline, TIMELINE_STEPS, BadgeVariant } from './order-status.util';

describe('estadoEnEspanol', () => {
  it('debe traducir draft', () => expect(estadoEnEspanol('draft')).toBe('Borrador'));
  it('debe traducir confirmed', () => expect(estadoEnEspanol('confirmed')).toBe('Confirmada'));
  it('debe traducir pending_verification', () => expect(estadoEnEspanol('pending_verification')).toBe('Pendiente de verificación'));
  it('debe traducir paid', () => expect(estadoEnEspanol('paid')).toBe('Pagada'));
  it('debe traducir shipped', () => expect(estadoEnEspanol('shipped')).toBe('Enviada'));
  it('debe traducir delivered', () => expect(estadoEnEspanol('delivered')).toBe('Entregada'));
  it('debe traducir cancelled', () => expect(estadoEnEspanol('cancelled')).toBe('Cancelada'));
  it('debe retornar el estado original si no está en el mapa', () => expect(estadoEnEspanol('unknown')).toBe('unknown'));
});

describe('colorBadge', () => {
  it('debe retornar warning para draft', () => expect(colorBadge('draft')).toBe('warning'));
  it('debe retornar info para confirmed', () => expect(colorBadge('confirmed')).toBe('info'));
  it('debe retornar success para paid', () => expect(colorBadge('paid')).toBe('success'));
  it('debe retornar error para cancelled', () => expect(colorBadge('cancelled')).toBe('error'));
  it('debe retornar default para unknown', () => expect(colorBadge('unknown')).toBe('default'));
});

describe('indiceTimeline', () => {
  it('debe retornar -1 para cancelled', () => expect(indiceTimeline('cancelled')).toBe(-1));
  it('debe retornar 0 para draft', () => expect(indiceTimeline('draft')).toBe(0));
  it('debe retornar 1 para confirmed', () => expect(indiceTimeline('confirmed')).toBe(1));
  it('debe retornar 3 para paid', () => expect(indiceTimeline('paid')).toBe(3));
  it('debe retornar -1 para estado desconocido', () => expect(indiceTimeline('unknown')).toBe(-1));
});

describe('TIMELINE_STEPS', () => {
  it('debe tener 6 pasos', () => expect(TIMELINE_STEPS).toHaveLength(6));
  it('debe empezar con draft', () => expect(TIMELINE_STEPS[0].key).toBe('draft'));
  it('debe terminar con delivered', () => expect(TIMELINE_STEPS[5].key).toBe('delivered'));
});

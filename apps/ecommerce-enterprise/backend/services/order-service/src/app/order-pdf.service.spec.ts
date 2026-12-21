import { BadRequestException } from '@nestjs/common';
import { OrderPdfService } from './order-pdf.service';
import { Order } from './order.entity';
import { OrderItem } from './order-item.entity';

describe('OrderPdfService', () => {
  let service: OrderPdfService;

  beforeEach(() => {
    service = new OrderPdfService();
  });

  it('debe estar definido', () => expect(service).toBeDefined());

  it('genera HTML con datos de la orden', () => {
    const orden = {
      id: 42, userId: 1, total: 900, subtotal: 1000, currency: 'CUP',
      status: 'paid', discountPercent: 10, discountAmount: 100, freeShipping: true,
      couponCode: 'DESC10', metodoPago: 'enzona_wallet',
      direccionEnvio: { calle: 'Calle 1', numero: '10', municipio: 'Plaza', provincia: 'La Habana', pais: 'Cuba', nombreDestinatario: 'Juan', telefono: '5551234' },
      items: [
        { id: 1, productId: 1, nombre: 'Mouse', price: 500, quantity: 2, currency: 'CUP' },
      ] as OrderItem[],
      createdAt: new Date('2026-09-07'), updatedAt: new Date('2026-09-07'),
    } as unknown as Order;

    const html = service.generarHtmlOrden(orden);
    expect(html).toContain('Orden #42');
    expect(html).toContain('Mouse');
    expect(html).toContain('Descuento');
    expect(html).toContain('GRATIS');
    expect(html).toContain('Calle 1');
    expect(html).toContain('Juan');
    expect(html).toContain('Spec-IT');
    expect(html).toContain('badge-paid');
  });

  it('genera HTML sin descuento ni dirección', () => {
    const orden = {
      id: 1, userId: 1, total: 500, subtotal: 500, currency: 'CUP',
      status: 'draft', discountPercent: 0, discountAmount: 0, freeShipping: false,
      couponCode: null, metodoPago: null, direccionEnvio: null,
      items: [],
      createdAt: new Date(), updatedAt: new Date(),
    } as unknown as Order;

    const html = service.generarHtmlOrden(orden);
    expect(html).toContain('Orden #1');
    expect(html).not.toContain('Descuento');
    expect(html).toContain('No especificada');
    expect(html).toContain('badge-draft');
  });

  it('recalcula el subtotal desde las líneas cuando la orden lo guardó en 0', () => {
    // Caso real de la orden #206: subtotal legacy en 0, ítem de 0.02 y total
    // 0.03 porque el envío de 0.01 no quedó guardado en shipping_cost.
    const orden = {
      id: 206, userId: 1, total: 0.03, subtotal: 0, currency: 'CUP',
      status: 'delivered', discountPercent: 0, discountAmount: 0, freeShipping: false,
      shippingCost: 0, couponCode: null, metodoPago: 'enzona_wallet',
      direccionEnvio: null,
      items: [
        { id: 139, productId: 2, nombre: 'Large Cabinet', price: 0.02, quantity: 1, currency: 'CUP' },
      ] as OrderItem[],
      createdAt: new Date('2026-11-20'), updatedAt: new Date('2026-11-20'),
    } as unknown as Order;

    const html = service.generarHtmlOrden(orden);
    expect(html).toContain('<span>Subtotal:</span><span>0.02 CUP</span>');
    expect(html).toContain('<span>Envío:</span><span>0.01 CUP</span>');
    expect(html).toContain('<span>Total:</span><span>0.03 CUP</span>');
  });

  it('no muestra desglose de subtotal cuando la orden no tiene líneas', () => {
    const orden = {
      id: 69, userId: 1, total: 320, subtotal: 0, currency: 'CUP',
      status: 'paid', discountPercent: 0, discountAmount: 0, freeShipping: false,
      shippingCost: 0, couponCode: null, metodoPago: null, direccionEnvio: null,
      items: [],
      createdAt: new Date(), updatedAt: new Date(),
    } as unknown as Order;

    const html = service.generarHtmlOrden(orden);
    expect(html).not.toContain('<span>Subtotal:</span>');
    expect(html).toContain('<span>Total:</span><span>320.00 CUP</span>');
  });

  describe('generarHtmlDocumento', () => {
    const ordenDoc = {
      id: 227, userId: 1, total: 900, subtotal: 1000, currency: 'CUP',
      status: 'paid', discountPercent: 10, discountAmount: 100, freeShipping: false,
      shippingCost: 0, couponCode: null, metodoPago: 'enzona_wallet',
      trackingNumber: 'SP-2026-000042', carrier: null, shippedAt: null, deliveredAt: null,
      direccionEnvio: {
        nombreDestinatario: 'Juan Pérez', calle: 'Calle 1', numero: '10',
        entreCalles: 'A y B', municipio: 'Plaza', provincia: 'La Habana',
        codigoPostal: '10400', pais: 'Cuba', telefono: '5551234',
        carnetIdentidad: '85010112345',
      },
      items: [
        { id: 1, productId: 1, nombre: 'Mouse', price: 500, quantity: 2, currency: 'CUP' },
        { id: 2, productId: 2, nombre: 'Teclado', price: 0.02, quantity: 1, currency: 'CUP' },
      ] as OrderItem[],
      notas: 'Llamar antes de llegar',
      createdAt: new Date('2026-12-01'), updatedAt: new Date('2026-12-01'),
    } as unknown as Order;

    it('reutiliza el recibo completo para el tipo factura', () => {
      expect(service.generarHtmlDocumento(ordenDoc, 'factura')).toBe(
        service.generarHtmlOrden(ordenDoc),
      );
    });

    it('genera la lista de empaque con artículos y sin montos', () => {
      const html = service.generarHtmlDocumento(ordenDoc, 'lista_empaque');
      expect(html).toContain('Lista de empaque');
      expect(html).toContain('Mouse');
      expect(html).toContain('Teclado');
      expect(html).toContain('Total de artículos: <strong>3</strong>');
      expect(html).toContain('Empacado por');
      expect(html).toContain('Llamar antes de llegar');
      expect(html).not.toContain('CUP');
    });

    it('genera el manifiesto con remitente, destinatario, guía y firmas', () => {
      const html = service.generarHtmlDocumento(ordenDoc, 'manifiesto');
      expect(html).toContain('Manifiesto de entrega de bultos');
      expect(html).toContain('Spec-IT');
      expect(html).toContain('Juan Pérez');
      expect(html).toContain('SP-2026-000042');
      expect(html).toContain('Carné');
      expect(html).toContain('repartidor');
    });

    it('genera el comprobante de entrega con artículos y firma del cliente', () => {
      const html = service.generarHtmlDocumento(ordenDoc, 'comprobante_entrega');
      expect(html).toContain('Comprobante de entrega');
      expect(html).toContain('Mouse');
      expect(html).toContain('Firma del cliente');
      expect(html).toContain('Declaro haber recibido');
    });

    it('rechaza el tipo otro (se sube manualmente)', () => {
      expect(() => service.generarHtmlDocumento(ordenDoc, 'otro')).toThrow(BadRequestException);
    });

    it('escapa el HTML de los datos del cliente', () => {
      const conHtml = {
        ...ordenDoc,
        notas: '<script>alert(1)</script>',
      } as unknown as Order;
      const html = service.generarHtmlDocumento(conHtml, 'lista_empaque');
      expect(html).not.toContain('<script>alert(1)</script>');
      expect(html).toContain('&lt;script&gt;');
    });

    it('funciona con una orden sin items ni dirección', () => {
      const vacia = {
        ...ordenDoc,
        direccionEnvio: null,
        items: [],
        notas: null,
        trackingNumber: null,
      } as unknown as Order;
      const html = service.generarHtmlDocumento(vacia, 'manifiesto');
      expect(html).toContain('No especificado');
      expect(html).toContain('Manifiesto de entrega de bultos');
    });
  });
});

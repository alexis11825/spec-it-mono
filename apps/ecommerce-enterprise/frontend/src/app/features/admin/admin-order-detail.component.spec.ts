import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { AdminOrderDetailComponent } from './admin-order-detail.component';
import { AdminOrderPayment, AdminService } from './admin.service';
import { TranslationService } from '../../core/i18n';
import { ToastrService } from '../../core/services/toastr.service';

describe('AdminOrderDetailComponent — reembolso', () => {
  let component: AdminOrderDetailComponent;
  let adminMock: { reembolsarPago: jest.Mock; reembolsarPagoManual: jest.Mock; reintentarComprobante: jest.Mock; listarComprobantesOrden: jest.Mock };
  let toastr: ToastrService;

  const pagoCompletado: AdminOrderPayment = {
    paymentId: 10,
    orderId: 1,
    amount: 250,
    currency: 'CUP',
    method: 'enzona_wallet',
    status: 'completed',
  };

  beforeEach(() => {
    adminMock = {
      reembolsarPago: jest.fn(),
      reembolsarPagoManual: jest.fn(),
      reintentarComprobante: jest.fn().mockResolvedValue({ id: 7, estado: 'sincronizado' }),
      listarComprobantesOrden: jest.fn().mockResolvedValue([]),
    };

    TestBed.configureTestingModule({
      providers: [
        AdminOrderDetailComponent,
        { provide: AdminService, useValue: adminMock },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: { get: () => '1' } } },
        },
        {
          provide: TranslationService,
          useValue: { translate: jest.fn((clave: string) => clave) },
        },
      ],
    });

    component = TestBed.inject(AdminOrderDetailComponent);
    toastr = TestBed.inject(ToastrService);
    jest.spyOn(component, 'cargarOrden').mockResolvedValue(undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  it('reembolsa el pago, cierra el modal y recarga la orden', async () => {
    component.pago.set(pagoCompletado);
    component.confirmarReembolso.set(true);
    adminMock.reembolsarPago.mockResolvedValue({
      paymentId: 10,
      orderId: 1,
      status: 'refunded',
      refunded: true,
      enzonaRefunded: true,
    });

    await component.confirmarReembolsoPago();

    expect(adminMock.reembolsarPago).toHaveBeenCalledWith(10);
    expect(component.confirmarReembolso()).toBe(false);
    expect(component.cargarOrden).toHaveBeenCalledWith(1);
    expect(component.error()).toBeNull();
    expect(component.reembolsando()).toBe(false);
  });

  it('cierra el modal y muestra el error del backend cuando EnZona falla', async () => {
    component.pago.set(pagoCompletado);
    component.confirmarReembolso.set(true);
    adminMock.reembolsarPago.mockRejectedValue(
      new Error('EnZona no pudo procesar el reembolso. El pago no fue modificado.'),
    );

    await component.confirmarReembolsoPago();

    expect(component.confirmarReembolso()).toBe(false);
    expect(component.error()).toContain('EnZona no pudo procesar el reembolso');
    expect(component.reembolsando()).toBe(false);
  });

  it('trata refunded:false como error aunque la petición responda 200', async () => {
    component.pago.set(pagoCompletado);
    component.confirmarReembolso.set(true);
    adminMock.reembolsarPago.mockResolvedValue({
      paymentId: 10,
      orderId: 1,
      status: 'completed',
      refunded: false,
      enzonaRefunded: false,
    });

    await component.confirmarReembolsoPago();

    expect(component.error()).toBeTruthy();
    expect(component.confirmarReembolso()).toBe(false);
    expect(component.cargarOrden).not.toHaveBeenCalled();
  });

  it('no envía la petición si no hay pago cargado', async () => {
    component.pago.set(null);
    component.confirmarReembolso.set(true);
    const errorSpy = jest.spyOn(toastr, 'error');

    await component.confirmarReembolsoPago();

    expect(adminMock.reembolsarPago).not.toHaveBeenCalled();
    expect(component.confirmarReembolso()).toBe(false);
    expect(errorSpy).toHaveBeenCalled();
  });

  it('ofrece el reembolso automático para pagos QR y el manual para Transfermovil', () => {
    component.pago.set({ ...pagoCompletado, method: 'enzona_qr' });
    expect(component.reembolsoNoDisponible()).toBe(false);

    component.pago.set({ ...pagoCompletado, method: 'transfermovil' });
    expect(component.reembolsoNoDisponible()).toBe(true);
  });

  it('registra un reembolso manual con su referencia y recarga la orden', async () => {
    component.pago.set({ ...pagoCompletado, method: 'enzona_qr' });
    component.confirmarReembolsoManual.set(true);
    component.referenciaManual.set('2ZTnoCBUmYjd');
    adminMock.reembolsarPagoManual.mockResolvedValue({
      paymentId: 10,
      orderId: 1,
      status: 'refunded',
      refunded: true,
      manual: true,
    });

    await component.confirmarReembolsoManualPago();

    expect(adminMock.reembolsarPagoManual).toHaveBeenCalledWith(10, '2ZTnoCBUmYjd', undefined);
    expect(component.confirmarReembolsoManual()).toBe(false);
    expect(component.cargarOrden).toHaveBeenCalledWith(1);
    expect(component.reembolsandoManual()).toBe(false);
  });

  it('exige la referencia antes de registrar el reembolso manual', async () => {
    component.pago.set(pagoCompletado);
    component.referenciaManual.set('   ');
    const errorSpy = jest.spyOn(toastr, 'error');

    await component.confirmarReembolsoManualPago();

    expect(adminMock.reembolsarPagoManual).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalled();
  });

  it('reintenta un comprobante contable y recarga la lista', async () => {
    const comprobante = {
      id: 7, orderId: 1, paymentId: 10, tipo: 'cobro', estado: 'error' as const,
      monto: 100, moneda: 'CUP', odooModel: null, odooId: null, odooRef: null,
      intentos: 2, ultimoError: 'Odoo caído', createdAt: '', updatedAt: '',
    };
    adminMock.listarComprobantesOrden.mockResolvedValue([{ ...comprobante, estado: 'sincronizado' }]);

    await component.reintentarComprobante(comprobante);

    expect(adminMock.reintentarComprobante).toHaveBeenCalledWith(1, 7);
    expect(adminMock.listarComprobantesOrden).toHaveBeenCalledWith(1);
    expect(component.comprobantes()[0].estado).toBe('sincronizado');
    expect(component.reintentandoComprobante()).toBeNull();
  });
});
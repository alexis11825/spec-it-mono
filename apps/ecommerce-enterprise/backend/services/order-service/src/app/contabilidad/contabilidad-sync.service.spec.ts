import { ContabilidadSyncService } from './contabilidad-sync.service';

function esFindOperator(valor: any): boolean {
  return valor !== null && typeof valor === 'object' && typeof valor.type === 'string' && 'value' in valor;
}

function coincide(fila: any, where: Record<string, any>): boolean {
  return Object.entries(where).every(([clave, valor]) => {
    if (esFindOperator(valor)) {
      if (valor.type === 'isNull') return fila[clave] === null;
      return true;
    }
    return fila[clave] === valor;
  });
}

function crearComprobanteRepoFake() {
  let secuencia = 0;
  const rows: any[] = [];
  const repo: any = {
    rows,
    findOneBy: jest.fn(async (where: Record<string, any>) => rows.find((r) => coincide(r, where)) ?? null),
    find: jest.fn(async (opciones?: Record<string, any>) => {
      let resultado = rows.filter((r) => coincide(r, opciones?.where ?? {}));
      const estado = opciones?.where?.estado;
      if (estado && typeof estado === 'object' && estado.type === 'in') {
        resultado = rows.filter((r) => estado.value.includes(r.estado));
      }
      return resultado.sort((a, b) => a.id - b.id);
    }),
    update: jest.fn(async (id: number, parcial: Record<string, any>) => {
      const fila = rows.find((r) => r.id === id);
      if (fila) Object.assign(fila, parcial);
      return { affected: fila ? 1 : 0 };
    }),
    insertar: (
      orderId: number,
      paymentId: number | null,
      tipo: string,
      monto: number,
      moneda: string,
      payload: Record<string, any>,
    ) => {
      const existe = rows.some(
        (r) => r.orderId === orderId && r.paymentId === paymentId && r.tipo === tipo,
      );
      if (existe) return;
      rows.push({
        id: ++secuencia,
        orderId,
        paymentId,
        tipo,
        estado: 'pendiente',
        monto,
        moneda,
        payload,
        odooModel: null,
        odooId: null,
        odooRef: null,
        intentos: 0,
        ultimoError: null,
      });
    },
  };
  return repo;
}

function crearOdooMock() {
  const estado = {
    fallar: false,
    pagos: new Map<string, number>(),
    wizardsPago: new Map<number, { memo: string }>(),
    siguientePagoId: 900,
    siguienteWizardId: 800,
    reversiones: [] as Array<{ motivo: string }>,
    notaCreada: false,
  };

  const odoo: any = {
    estado,
    searchRead: jest.fn(async (model: string, domain: any[] = []) => {
      if (model === 'res.partner') {
        if (domain.some((d) => d[0] === 'email' || d[0] === 'vat')) return [];
        return [];
      }
      if (model === 'res.country') return [{ id: 165 }];
      if (model === 'res.company') {
        if (domain.some((d) => d[0] === 'id')) {
          return [{ id: 1, account_sale_tax_id: [55, 'ITBIS 10% (Ventas)'] }];
        }
        return [{ id: 1 }];
      }
      if (model === 'account.account') {
        const codigo = domain.find((d) => d[0] === 'code')?.[2];
        const mapa: Record<string, number> = {
          '7100': 71,
          '7900': 79,
          '1110': 111,
          '1100': 110,
          '5100': 51,
          '1300': 13,
          '1200': 12,
          '3300': 33,
        };
        return mapa[codigo] ? [{ id: mapa[codigo] }] : [];
      }
      if (model === 'account.journal') {
        const tipo = domain.find((d) => d[0] === 'type')?.[2];
        const mapa: Record<string, number> = { sale: 1, general: 2, bank: 3, cash: 4 };
        return mapa[tipo] ? [{ id: mapa[tipo] }] : [];
      }
      if (model === 'account.tax') return [{ id: 55 }];
      if (model === 'account.move') {
        const ref = domain.find((d) => d[0] === 'ref' && d[1] === '=')?.[2];
        if (domain.some((d) => d[0] === 'move_type' && d[2] === 'out_refund')) {
          return estado.notaCreada ? [{ id: 960, state: 'draft' }] : [];
        }
        if (ref) return [];
        const reversed = domain.find((d) => d[0] === 'reversed_entry_id');
        if (reversed) return estado.notaCreada ? [{ id: 960, state: 'draft' }] : [];
        return [];
      }
      if (model === 'account.payment') {
        const memo = domain.find((d) => d[0] === 'memo')?.[2];
        const id = estado.pagos.get(memo);
        return id ? [{ id }] : [];
      }
      return [];
    }),
    createRecord: jest.fn(async (model: string, data: Record<string, any>) => {
      if (estado.fallar && model === 'account.move') {
        throw new Error('Odoo no disponible');
      }
      if (model === 'res.partner') return { id: 300 };
      if (model === 'account.move') {
        if (data.ref === 'ECOMP-FACT-42' || data.ref === 'ECOMP-FACT-43') return { id: 700 };
        if (String(data.ref).startsWith('ECOMP-ENVIO-REV')) return { id: 740 };
        if (String(data.ref).startsWith('ECOMP-COGS-REV')) return { id: 750 };
        if (String(data.ref).startsWith('ECOMP-ENVIO')) return { id: 710 };
        if (String(data.ref).startsWith('ECOMP-COGS')) return { id: 720 };
        return { id: 799 };
      }
      if (model === 'account.payment.register') {
        const id = estado.siguienteWizardId++;
        estado.wizardsPago.set(id, { memo: data.communication });
        return { id };
      }
      if (model === 'account.move.reversal') {
        estado.reversiones.push({ motivo: data.reason });
        return { id: 950 };
      }
      return { id: 1 };
    }),
    executeMethod: jest.fn(async (model: string, method: string, ids: number[]) => {
      if (estado.fallar && model === 'account.move') {
        throw new Error('Odoo no disponible');
      }
      if (model === 'account.payment.register' && method === 'action_create_payments') {
        const wizard = estado.wizardsPago.get(ids[0]);
        if (wizard) estado.pagos.set(wizard.memo, estado.siguientePagoId++);
      }
      if (model === 'account.move.reversal' && method === 'refund_moves') {
        estado.notaCreada = true;
      }
      return true;
    }),
  };
  return odoo;
}

function crearContexto() {
  const orden = {
    id: 42,
    userId: 3,
    subtotal: 110,
    discountAmount: 10,
    shippingCost: 20,
    total: 120,
    currency: 'CUP',
    metodoPago: 'enzona_wallet',
    direccionEnvio: { carnetIdentidad: '12345678901', telefono: '5550101' },
    items: [{ productId: 10, nombre: 'Camisa', price: 55, quantity: 2 }],
  };
  const comprobanteRepo = crearComprobanteRepoFake();
  const orderRepo: any = {
    findOne: jest.fn(async () => orden),
    findOneBy: jest.fn(async () => orden),
  };
  const odoo = crearOdooMock();
  const dataSource: any = {
    query: jest.fn(async (sql: string, params: any[] = []) => {
      if (sql.includes('INSERT INTO comprobantes_contables')) {
        const [orderId, paymentId, tipo, monto, moneda, payload] = params;
        comprobanteRepo.insertar(orderId, paymentId, tipo, monto, moneda, JSON.parse(payload));
        return [];
      }
      if (sql.includes('FROM payments')) {
        return [{ id: 7, method: 'enzona_wallet', enzona_transaction_id: 'TX-1', status: 'completed' }];
      }
      if (sql.includes('FROM products')) {
        return [{ id: 10, odoo_id: 500, cost_price: 4 }];
      }
      if (sql.includes('FROM users')) {
        return [{ id: 3, nombre: 'Ana', apellido: 'Pérez', email: 'ana@test.cu', telefono: '5550101' }];
      }
      return [];
    }),
  };
  const handlers = new Map<string, (msg: any) => Promise<void>>();
  const redisService: any = {
    subscribeStream: jest.fn(async (stream: string, _group: string, handler: any) => {
      handlers.set(stream, handler);
    }),
  };
  const configService: any = {
    get: jest.fn((_key: string, valorDefecto?: any) => valorDefecto),
  };

  const service = new ContabilidadSyncService(
    comprobanteRepo,
    orderRepo,
    dataSource,
    odoo,
    redisService,
    configService,
  );

  const dispararEvento = async (stream: string, payload: Record<string, any>) => {
    const handler = handlers.get(stream);
    if (!handler) throw new Error(`Sin handler para ${stream}`);
    await handler({ payload: JSON.stringify(payload) });
  };

  return { service, orden, comprobanteRepo, orderRepo, odoo, dataSource, handlers, dispararEvento };
}

describe('ContabilidadSyncService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('emite factura con ITBIS encima, cobro, envío a 7900 y COGS al recibir payment.completed', async () => {
    const { service, odoo, comprobanteRepo, dispararEvento } = crearContexto();
    await service.onModuleInit();

    await dispararEvento('payment.completed', { orderId: 42, transactionId: 'TX-1', status: 'completed' });

    const porTipo = (tipo: string) => comprobanteRepo.rows.find((r: any) => r.tipo === tipo);
    expect(comprobanteRepo.rows).toHaveLength(4);
    expect(porTipo('factura_venta')).toMatchObject({ estado: 'sincronizado', odooId: 700, monto: 100 });
    expect(porTipo('cobro')).toMatchObject({ estado: 'sincronizado', odooId: 900, paymentId: 7 });
    expect(porTipo('ingreso_envio')).toMatchObject({ estado: 'sincronizado', odooId: 710, monto: 20 });
    expect(porTipo('costo_venta')).toMatchObject({ estado: 'sincronizado', odooId: 720, monto: 8 });

    const factura = odoo.createRecord.mock.calls.find(
      ([model, data]: any[]) => model === 'account.move' && data.move_type === 'out_invoice',
    );
    expect(factura).toBeDefined();
    expect(factura[1]).toMatchObject({
      partner_id: 300,
      journal_id: 1,
      ref: 'ECOMP-FACT-42',
      invoice_origin: 'ECOM-42',
    });
    const linea = factura[1].invoice_line_ids[0][2];
    expect(linea).toMatchObject({
      product_id: 500,
      quantity: 2,
      price_unit: 50,
      account_id: 71,
      tax_ids: [[6, 0, [55]]],
    });

    const registroCobro = odoo.createRecord.mock.calls.find(
      ([model]: any[]) => model === 'account.payment.register',
    );
    expect(registroCobro[1]).toMatchObject({
      journal_id: 3,
      amount: 100,
      communication: 'ECOMP-PAY-42-7',
    });

    const envio = odoo.createRecord.mock.calls.find(
      ([model, data]: any[]) => model === 'account.move' && data.ref === 'ECOMP-ENVIO-42',
    );
    expect(envio[1].line_ids[0][2]).toMatchObject({ account_id: 111, debit: 20, credit: 0 });
    expect(envio[1].line_ids[1][2]).toMatchObject({ account_id: 79, debit: 0, credit: 20 });

    const cogs = odoo.createRecord.mock.calls.find(
      ([model, data]: any[]) => model === 'account.move' && data.ref === 'ECOMP-COGS-42',
    );
    expect(cogs[1].line_ids[0][2]).toMatchObject({ account_id: 51, debit: 8 });
    expect(cogs[1].line_ids[1][2]).toMatchObject({ account_id: 13, credit: 8 });
  });

  it('no duplica comprobantes ni llamadas a Odoo si el evento se reentrega', async () => {
    const { service, odoo, comprobanteRepo, dispararEvento } = crearContexto();
    await service.onModuleInit();

    await dispararEvento('payment.completed', { orderId: 42 });
    const llamadasPrimeraVez = odoo.createRecord.mock.calls.length;

    await dispararEvento('payment.completed', { orderId: 42 });

    expect(comprobanteRepo.rows).toHaveLength(4);
    expect(odoo.createRecord.mock.calls.length).toBe(llamadasPrimeraVez);
  });

  it('deja el comprobante en error si Odoo falla y lo reintenta con el cron', async () => {
    const { service, odoo, comprobanteRepo, dispararEvento } = crearContexto();
    await service.onModuleInit();

    odoo.estado.fallar = true;
    await dispararEvento('payment.completed', { orderId: 42 });

    const factura = comprobanteRepo.rows.find((r: any) => r.tipo === 'factura_venta');
    expect(factura.estado).toBe('error');
    expect(factura.intentos).toBe(1);
    expect(factura.ultimoError).toContain('Odoo no disponible');

    odoo.estado.fallar = false;
    await service.reintentarPendientes();

    const facturaFinal = comprobanteRepo.rows.find((r: any) => r.tipo === 'factura_venta');
    expect(facturaFinal.estado).toBe('sincronizado');
    expect(facturaFinal.odooId).toBe(700);
    expect(comprobanteRepo.rows.every((r: any) => r.estado === 'sincronizado')).toBe(true);
  });

  it('emite nota de crédito, reembolso y reversos al recibir payment.refunded', async () => {
    const { service, odoo, comprobanteRepo, dispararEvento } = crearContexto();
    await service.onModuleInit();

    // Factura original ya sincronizada.
    comprobanteRepo.insertar(42, null, 'factura_venta', 100, 'CUP', { base: 100 });
    Object.assign(comprobanteRepo.rows[0], { estado: 'sincronizado', odooId: 700, odooModel: 'account.move' });

    await dispararEvento('payment.refunded', {
      orderId: 42,
      paymentId: 7,
      amount: 120,
      reason: 'Cliente devolvió la mercancía',
    });

    const porTipo = (tipo: string) => comprobanteRepo.rows.find((r: any) => r.tipo === tipo);
    expect(porTipo('nota_credito')).toMatchObject({ estado: 'sincronizado', odooId: 960, paymentId: 7 });
    expect(porTipo('reembolso_pago')).toMatchObject({ estado: 'sincronizado', paymentId: 7 });
    expect(porTipo('reverso_envio')).toMatchObject({ estado: 'sincronizado', odooId: 740 });
    expect(porTipo('reverso_costo_venta')).toMatchObject({ estado: 'sincronizado', odooId: 750 });

    expect(odoo.estado.reversiones[0].motivo).toBe('Cliente devolvió la mercancía');
    const reembolso = odoo.createRecord.mock.calls.find(
      ([model, data]: any[]) => model === 'account.payment.register' && data.communication === 'ECOMP-REFUND-42-7',
    );
    expect(reembolso[1]).toMatchObject({ journal_id: 3, amount: 100 });

    const reversoEnvio = odoo.createRecord.mock.calls.find(
      ([model, data]: any[]) => model === 'account.move' && data.ref === 'ECOMP-ENVIO-REV-42-7',
    );
    expect(reversoEnvio[1].line_ids[0][2]).toMatchObject({ account_id: 79, debit: 20 });
    expect(reversoEnvio[1].line_ids[1][2]).toMatchObject({ account_id: 111, credit: 20 });

    const reversoCogs = odoo.createRecord.mock.calls.find(
      ([model, data]: any[]) => model === 'account.move' && data.ref === 'ECOMP-COGS-REV-42-7',
    );
    expect(reversoCogs[1].line_ids[0][2]).toMatchObject({ account_id: 13, debit: 8 });
    expect(reversoCogs[1].line_ids[1][2]).toMatchObject({ account_id: 51, credit: 8 });
  });

  it('reintentar() reinicia intentos y sincroniza un comprobante fallido', async () => {
    const { service, odoo, comprobanteRepo } = crearContexto();
    comprobanteRepo.insertar(42, null, 'costo_venta', 8, 'CUP', { monto: 8 });
    const fila = comprobanteRepo.rows[0];
    Object.assign(fila, { estado: 'fallido', intentos: 5, ultimoError: 'agotado' });

    const resultado = await service.reintentar(42, fila.id);

    expect(odoo.createRecord).toHaveBeenCalled();
    expect(resultado.estado).toBe('sincronizado');
    expect(resultado.odooId).toBe(720);
  });

  it('resumen() agrega conteos por estado/tipo, cobertura y comprobantes atascados', async () => {
    const { service, dataSource } = crearContexto();
    dataSource.query.mockImplementation(async (sql: string) => {
      if (sql.includes('GROUP BY estado')) {
        return [{ estado: 'sincronizado', total: 4 }, { estado: 'error', total: 1 }];
      }
      if (sql.includes('GROUP BY tipo, estado')) {
        return [
          { tipo: 'factura_venta', estado: 'sincronizado', total: 1 },
          { tipo: 'cobro', estado: 'error', total: 1 },
        ];
      }
      if (sql.includes('COUNT(DISTINCT o.id)')) return [{ total: 3 }];
      if (sql.includes('COUNT(DISTINCT c.order_id)')) return [{ total: 2 }];
      if (sql.includes('NOT EXISTS')) return [{ id: 99 }];
      if (sql.includes('ultimo_error AS')) {
        return [{
          id: 2,
          orderId: 43,
          tipo: 'cobro',
          estado: 'error',
          intentos: 2,
          ultimoError: 'Odoo caído',
          updatedAt: new Date('2026-12-27T11:00:00.000Z'),
        }];
      }
      if (sql.includes('MAX(updated_at)')) return [{ ultima: new Date('2026-12-27T10:00:00.000Z') }];
      return [];
    });

    const res = await service.resumen();

    expect(res.porEstado).toEqual({ pendiente: 0, sincronizado: 4, error: 1, fallido: 0 });
    expect(res.porTipo).toEqual([
      { tipo: 'factura_venta', estado: 'sincronizado', total: 1 },
      { tipo: 'cobro', estado: 'error', total: 1 },
    ]);
    expect(res.ordenesPagadas).toBe(3);
    expect(res.facturasSincronizadas).toBe(2);
    expect(res.ordenesPagadasSinFactura).toEqual([99]);
    expect(res.problematicos).toEqual([{
      id: 2,
      orderId: 43,
      tipo: 'cobro',
      estado: 'error',
      intentos: 2,
      ultimoError: 'Odoo caído',
      updatedAt: '2026-12-27T11:00:00.000Z',
    }]);
    expect(res.ultimaSincronizacion).toBe('2026-12-27T10:00:00.000Z');
  });
});

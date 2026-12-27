import { ContabilidadSyncService } from './contabilidad-sync.service';

function esFindOperator(valor: unknown): boolean {
  return valor !== null && typeof valor === 'object' && typeof (valor as any).type === 'string';
}

function coincide(fila: Record<string, any>, where: Record<string, any>): boolean {
  return Object.entries(where).every(([clave, valor]) => {
    if (esFindOperator(valor)) {
      if ((valor as any).type === 'isNull') return fila[clave] === null;
      return true;
    }
    return fila[clave] === valor;
  });
}

function crearComprobanteRepoFake(rowsIniciales: any[] = []) {
  let secuencia = rowsIniciales.reduce((max, r) => Math.max(max, r.id ?? 0), 0);
  const rows: any[] = [...rowsIniciales];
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

function filaBase(over: Record<string, any> = {}): Record<string, any> {
  return {
    id: 1,
    orderId: 42,
    paymentId: null,
    tipo: 'factura_venta',
    estado: 'pendiente',
    monto: 100,
    moneda: 'CUP',
    payload: {},
    odooModel: null,
    odooId: null,
    odooRef: null,
    intentos: 0,
    ultimoError: null,
    ...over,
  };
}

interface Opciones {
  order?: any | null;
  rows?: any[];
  config?: Record<string, string>;
  query?: (sql: string, params: any[]) => any;
  odooSearch?: (model: string, domain: any[]) => any;
  odooCreate?: (model: string, data: any, context: any) => any;
  odooExecute?: (model: string, method: string, ids: number[], kwargs: any, context: any) => any;
  comprobanteRepo?: any;
  orderRepo?: any;
}

function crearServicio(opciones: Opciones = {}) {
  const ordenPorDefecto = {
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
  const orden = opciones.order === undefined ? ordenPorDefecto : opciones.order;
  const comprobanteRepo = opciones.comprobanteRepo ?? crearComprobanteRepoFake(opciones.rows ?? []);
  const orderRepo: any = opciones.orderRepo ?? {
    findOne: jest.fn(async () => orden),
    findOneBy: jest.fn(async () => orden),
  };
  const estadoOdoo = {
    pagos: new Map<string, number>(),
    wizardsPago: new Map<number, { memo: string }>(),
    siguientePagoId: 900,
    siguienteWizardId: 800,
    reversiones: [] as any[],
    notaCreada: false,
  };

  const odooSearchPorDefecto = async (model: string, domain: any[] = []): Promise<any> => {
    if (model === 'res.partner') return [];
    if (model === 'res.country') return [{ id: 165 }];
    if (model === 'res.company') {
      if (domain.some((d) => d[0] === 'id')) {
        return [{ id: 1, account_sale_tax_id: [55, 'ITBIS 10% (Ventas)'] }];
      }
      if (domain.some((d) => d[0] === 'account_fiscal_country_id')) return [{ id: 1 }];
      return [{ id: 1 }];
    }
    if (model === 'account.account') {
      const codigo = domain.find((d) => d[0] === 'code')?.[2];
      const mapa: Record<string, number> = {
        '7100': 71, '7900': 79, '1110': 111, '1100': 110, '5100': 51, '1300': 13, '1200': 12, '3300': 33,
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
      if (domain.some((d) => d[0] === 'move_type' && d[2] === 'out_refund')) {
        return estadoOdoo.notaCreada ? [{ id: 960, state: 'draft' }] : [];
      }
      if (domain.some((d) => d[0] === 'ref' && d[1] === '=')) return [];
      return [];
    }
    if (model === 'account.payment') {
      const memo = domain.find((d) => d[0] === 'memo')?.[2];
      const id = estadoOdoo.pagos.get(memo);
      return id ? [{ id }] : [];
    }
    return [];
  };

  const odooCreatePorDefecto = async (model: string, data: Record<string, any>) => {
    if (model === 'res.partner') return { id: 300 };
    if (model === 'account.move') return { id: 700 };
    if (model === 'account.payment.register') {
      const id = estadoOdoo.siguienteWizardId++;
      estadoOdoo.wizardsPago.set(id, { memo: data.communication });
      return { id };
    }
    if (model === 'account.move.reversal') {
      estadoOdoo.reversiones.push(data);
      return { id: 950 };
    }
    return { id: 1 };
  };

  const odooExecutePorDefecto = async (model: string, method: string, ids: number[]) => {
    if (model === 'account.payment.register' && method === 'action_create_payments') {
      const wizard = estadoOdoo.wizardsPago.get(ids[0]);
      if (wizard) estadoOdoo.pagos.set(wizard.memo, estadoOdoo.siguientePagoId++);
    }
    if (model === 'account.move.reversal' && method === 'refund_moves') {
      estadoOdoo.notaCreada = true;
    }
    return true;
  };

  const odoo: any = {
    searchRead: jest.fn(async (model: string, domain: any[] = []) => {
      if (opciones.odooSearch) {
        const res = opciones.odooSearch(model, domain);
        if (res !== undefined) return res;
      }
      return odooSearchPorDefecto(model, domain);
    }),
    createRecord: jest.fn(async (model: string, data: any, context?: any) => {
      if (opciones.odooCreate) {
        const res = opciones.odooCreate(model, data, context);
        if (res !== undefined) return res;
      }
      return odooCreatePorDefecto(model, data);
    }),
    executeMethod: jest.fn(async (model: string, method: string, ids: number[], kwargs?: any, context?: any) => {
      if (opciones.odooExecute) {
        const res = opciones.odooExecute(model, method, ids, kwargs, context);
        if (res !== undefined) return res;
      }
      return odooExecutePorDefecto(model, method, ids);
    }),
  };

  const queryPorDefecto = (sql: string, params: any[] = []) => {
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
  };

  const dataSource: any = {
    query: jest.fn(async (sql: string, params: any[] = []) => {
      if (opciones.query) {
        const res = opciones.query(sql, params);
        if (res !== undefined) return res;
      }
      return queryPorDefecto(sql, params);
    }),
  };

  const handlers = new Map<string, (msg: any) => Promise<void>>();
  const redisService: any = {
    subscribeStream: jest.fn(async (stream: string, _group: string, handler: any) => {
      handlers.set(stream, handler);
    }),
  };
  const configService: any = {
    get: jest.fn((key: string, valorDefecto?: any) => {
      if (opciones.config && key in opciones.config) return opciones.config[key];
      return valorDefecto;
    }),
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

  return { service, privado: service as any, orden, comprobanteRepo, orderRepo, odoo, dataSource, handlers, estadoOdoo, dispararEvento };
}

describe('ContabilidadSyncService — cobertura de ramas', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('helpers de cálculo', () => {
    it('calcularLineasFactura cubre vacíos, redondeo proporcional y valores nulos', () => {
      const { privado } = crearServicio();
      expect(privado.calcularLineasFactura({ items: [] }, 100, new Map())).toEqual([]);
      expect(
        privado.calcularLineasFactura({ items: [{ productId: 1, price: 10, quantity: 1 }] }, 0, new Map()),
      ).toEqual([]);
      expect(
        privado.calcularLineasFactura({ items: [{ productId: 1, price: 0, quantity: 1 }] }, 50, new Map()),
      ).toEqual([]);

      const productos = new Map([
        [1, { odooId: 11, costo: 1 }],
        [3, { odooId: null, costo: 0 }],
      ]);
      const lineas = privado.calcularLineasFactura(
        {
          items: [
            { productId: 1, nombre: null, price: 10, quantity: 1 },
            { productId: 2, nombre: 'Gorra', price: 20, quantity: 1 },
            { productId: 3, nombre: 'Extra', price: 30, quantity: 1 },
          ],
        },
        60,
        productos,
      );
      expect(lineas.map((l: any) => l.priceUnit)).toEqual([10, 20, 30]);
      expect(lineas[0]).toMatchObject({ nombre: 'Producto #1', productOdooId: 11 });
      expect(lineas[1].productOdooId).toBeNull();

      const lineaCantidadCero = privado.calcularLineasFactura(
        {
          items: [
            { productId: 1, nombre: 'Uno', price: 10, quantity: 1 },
            { productId: 2, nombre: 'Cero', price: 7, quantity: 0 },
          ],
        },
        10,
        productos,
      );
      expect(lineaCantidadCero[1]).toMatchObject({ quantity: 0, priceUnit: 7 });
    });

    it('calcularCogs cubre items nulos y productos sin coste', () => {
      const { privado } = crearServicio();
      expect(privado.calcularCogs({ items: null }, new Map())).toBe(0);
      expect(
        privado.calcularCogs(
          { items: [{ productId: 9, quantity: 3 }, { productId: 10, quantity: 2 }] },
          new Map([[10, { odooId: 5, costo: 4 }]]),
        ),
      ).toBe(8);
    });

    it('diarioDeMetodo y tasaItbis cubren todas las variantes', () => {
      const { privado } = crearServicio({ config: { ODOO_ITBIS_RATE: '16' } });
      expect(privado.diarioDeMetodo('enzona_qr')).toBe('bank');
      expect(privado.diarioDeMetodo('Transfermovil')).toBe('bank');
      expect(privado.diarioDeMetodo('efectivo')).toBe('cash');
      expect(privado.diarioDeMetodo(null)).toBe('cash');
      expect(privado.diarioDeMetodo('')).toBe('cash');
      expect(privado.tasaItbis()).toBe(16);

      const { privado: p2 } = crearServicio({ config: { ODOO_ITBIS_RATE: 'abc' } });
      expect(p2.tasaItbis()).toBe(10);
      const { privado: p3 } = crearServicio({ config: { ODOO_ITBIS_RATE: '-3' } });
      expect(p3.tasaItbis()).toBe(10);
      const { privado: p4 } = crearServicio({ config: { ODOO_ITBIS_RATE: '' } });
      expect(p4.tasaItbis()).toBe(10);
    });
  });

  describe('resolución de configuración en Odoo', () => {
    it('resolverCuenta usa override, cachea y borra la caché al fallar', async () => {
      const { privado, odoo } = crearServicio({ config: { ODOO_ACCOUNT_INCOME: '777' } });
      expect(await privado.resolverCuenta('7100', 'ODOO_ACCOUNT_INCOME')).toBe(777);
      expect(odoo.searchRead).not.toHaveBeenCalledWith('account.account', expect.anything(), expect.anything(), expect.anything());

      const { privado: p2, odoo: o2 } = crearServicio();
      const llamadasCuenta = () =>
        o2.searchRead.mock.calls.filter(([model]: any[]) => model === 'account.account').length;
      expect(await p2.resolverCuenta('7100', 'ODOO_ACCOUNT_INCOME')).toBe(71);
      expect(await p2.resolverCuenta('7100', 'ODOO_ACCOUNT_INCOME')).toBe(71);
      expect(llamadasCuenta()).toBe(1);

      const { privado: p3 } = crearServicio({ odooSearch: (model) => (model === 'account.account' ? [] : undefined) });
      await expect(p3.resolverCuenta('9999', 'ODOO_ACCOUNT_X')).rejects.toThrow('Cuenta contable 9999');
      await expect(p3.resolverCuenta('9999', 'ODOO_ACCOUNT_X')).rejects.toThrow('Cuenta contable 9999');
    });

    it('resolverDiario cubre overrides, MISC, general de reserva, caja→banco y error', async () => {
      const { privado } = crearServicio({ config: { ODOO_JOURNAL_SALE_ID: '44' } });
      expect(await privado.resolverDiario('sale')).toBe(44);

      const { privado: pMisc } = crearServicio({
        odooSearch: (model, domain) => {
          if (model !== 'account.journal') return undefined;
          if (domain.some((d) => d[2] === 'MISC')) return [{ id: 22 }];
          return undefined;
        },
      });
      expect(await pMisc.resolverDiario('misc')).toBe(22);

      const { privado: pMiscFallback } = crearServicio({
        odooSearch: (model, domain) => {
          if (model !== 'account.journal') return undefined;
          if (domain.some((d) => d[2] === 'MISC')) return [];
          return [{ id: 23 }];
        },
      });
      expect(await pMiscFallback.resolverDiario('misc')).toBe(23);

      const { privado: pCash } = crearServicio({
        odooSearch: (model, domain) => {
          if (model !== 'account.journal') return undefined;
          const tipo = domain.find((d) => d[0] === 'type')?.[2];
          if (tipo === 'cash') return [];
          if (tipo === 'bank') return [{ id: 25 }];
          return undefined;
        },
      });
      expect(await pCash.resolverDiario('cash')).toBe(25);

      const { privado: pBankErr } = crearServicio({
        odooSearch: (model, domain) => {
          if (model !== 'account.journal') return undefined;
          const tipo = domain.find((d) => d[0] === 'type')?.[2];
          return tipo === 'cash' || tipo === 'bank' ? [] : undefined;
        },
      });
      await expect(pBankErr.resolverDiario('cash')).rejects.toThrow('No hay diario de tipo "bank"');
    });

    it('resolverCompanyId cubre override, país fiscal, fallback y error', async () => {
      const { privado } = crearServicio({ config: { ODOO_COMPANY_ID: '9' } });
      expect(await privado.resolverCompanyId()).toBe(9);

      const { privado: pSinPais } = crearServicio({
        odooSearch: (model, domain) => {
          if (model === 'res.country') return [];
          if (model === 'res.company' && domain.length === 0) return [{ id: 5 }];
          return undefined;
        },
      });
      expect(await pSinPais.resolverCompanyId()).toBe(5);

      const { privado: pPaisSinEmpresa } = crearServicio({
        odooSearch: (model, domain) => {
          if (model === 'res.country') return [{ id: 51 }];
          if (model === 'res.company' && domain.some((d) => d[0] === 'account_fiscal_country_id')) return [];
          if (model === 'res.company') return [{ id: 6 }];
          return undefined;
        },
      });
      expect(await pPaisSinEmpresa.resolverCompanyId()).toBe(6);

      const { privado: pNoEmpresa } = crearServicio({
        odooSearch: (model) => {
          if (model === 'res.company') return [];
          if (model === 'res.country') return [{ id: 51 }];
          return undefined;
        },
      });
      await expect(pNoEmpresa.resolverCompanyId()).rejects.toThrow('No hay compañía');
    });

    it('resolverImpuestoItbisVenta cubre override, tax escalar, fallback y error', async () => {
      const { privado } = crearServicio({ config: { ODOO_TAX_ITBIS_SALE_ID: '88' } });
      expect(await privado.resolverImpuestoItbisVenta()).toBe(88);

      const { privado: pEscalar } = crearServicio({
        odooSearch: (model, domain) => {
          if (model === 'res.company' && domain.some((d) => d[0] === 'id')) return [{ id: 1, account_sale_tax_id: 56 }];
          return undefined;
        },
      });
      expect(await pEscalar.resolverImpuestoItbisVenta()).toBe(56);

      const { privado: pFallback } = crearServicio({
        odooSearch: (model, domain) => {
          if (model === 'res.company' && domain.some((d) => d[0] === 'id')) return [{ id: 1, account_sale_tax_id: false }];
          if (model === 'account.tax') return [{ id: 57 }];
          return undefined;
        },
      });
      expect(await pFallback.resolverImpuestoItbisVenta()).toBe(57);

      const { privado: pError } = crearServicio({
        odooSearch: (model, domain) => {
          if (model === 'res.company' && domain.some((d) => d[0] === 'id')) return [{ id: 1, account_sale_tax_id: null }];
          if (model === 'account.tax') return [];
          return undefined;
        },
      });
      await expect(pError.resolverImpuestoItbisVenta()).rejects.toThrow('Impuesto ITBIS 10%');
    });

    it('resolverPartner cubre caché, búsqueda por email/vat y creación con/sin datos', async () => {
      const { privado, odoo, orden } = crearServicio({
        odooSearch: (model, domain) => {
          if (model === 'res.partner') return [{ id: 400 }];
          return undefined;
        },
      });
      expect(await privado.resolverPartner(orden)).toBe(400);
      expect(await privado.resolverPartner(orden)).toBe(400);
      const llamadasPartner = odoo.searchRead.mock.calls.filter(([m]: any[]) => m === 'res.partner').length;
      expect(llamadasPartner).toBe(1);

      const { privado: pVat, odoo: oVat } = crearServicio({
        query: (sql) =>
          sql.includes('FROM users')
            ? [{ id: 3, nombre: 'Ana', email: null, telefono: null }]
            : undefined,
        odooSearch: (model, domain) => {
          if (model === 'res.partner') {
            return domain.some((d) => d[0] === 'vat') ? [{ id: 401 }] : [];
          }
          return undefined;
        },
      });
      expect(await pVat.resolverPartner({ userId: 3, direccionEnvio: { carnetIdentidad: 'V1' } })).toBe(401);
      expect(oVat.searchRead.mock.calls.some(([m, d]: any[]) => m === 'res.partner' && d[0][0] === 'vat')).toBe(true);

      const { privado: pDestinatario, odoo: oDest } = crearServicio({
        query: (sql) => (sql.includes('FROM users') ? [] : undefined),
        odooSearch: (model) => {
          if (model === 'res.partner') return [];
          if (model === 'res.country') return [];
          return undefined;
        },
      });
      expect(
        await pDestinatario.resolverPartner({
          userId: 8,
          direccionEnvio: { nombreDestinatario: 'Destino Final', telefono: '777' },
        }),
      ).toBe(300);
      const creadoDest = oDest.createRecord.mock.calls.find(([m]: any[]) => m === 'res.partner')?.[1];
      expect(creadoDest).toEqual({ name: 'Destino Final', phone: '777' });

      const { privado: pCliente, odoo: oCli } = crearServicio({
        query: (sql) => (sql.includes('FROM users') ? [] : undefined),
        odooSearch: (model) => {
          if (model === 'res.partner') return [];
          if (model === 'res.country') throw new Error('país no disponible');
          return undefined;
        },
      });
      expect(await pCliente.resolverPartner({ userId: 9, direccionEnvio: null })).toBe(300);
      const creadoCli = oCli.createRecord.mock.calls.find(([m]: any[]) => m === 'res.partner')?.[1];
      expect(creadoCli).toEqual({ name: 'Cliente #9' });
    });

    it('resolverPaisCu devuelve null si no existe', async () => {
      const { privado } = crearServicio({ odooSearch: (m) => (m === 'res.country' ? [] : undefined) });
      expect(await privado.resolverPaisCu()).toBeNull();
    });

    it('cargarProductos y cargarUsuario cubren vacíos y nulos', async () => {
      const { privado, dataSource } = crearServicio({
        query: (sql) => {
          if (sql.includes('FROM products')) return [{ id: 1, odoo_id: null, cost_price: null }];
          if (sql.includes('FROM users')) return [];
          return undefined;
        },
      });
      expect((await privado.cargarProductos([])).size).toBe(0);
      const productos = await privado.cargarProductos([1, 1, 'x' as any]);
      expect(productos.get(1)).toEqual({ odooId: null, costo: 0 });
      expect(await privado.cargarUsuario(1)).toBeNull();
      expect(dataSource.query).toHaveBeenCalled();
    });

    it('resolverFacturaId cubre comprobante sincronizado, Odoo posted/draft y error', async () => {
      const sincronizada = filaBase({ estado: 'sincronizado', odooId: 700 });
      const { privado } = crearServicio({ rows: [sincronizada] });
      expect(await privado.resolverFacturaId(42)).toBe(700);

      const { privado: pPosted, odoo: oPosted } = crearServicio({
        rows: [filaBase({ estado: 'error', odooId: null })],
        odooSearch: (model) => (model === 'account.move' ? [{ id: 701, state: 'posted' }] : undefined),
      });
      expect(await pPosted.resolverFacturaId(42)).toBe(701);
      expect(oPosted.executeMethod).not.toHaveBeenCalled();

      const { privado: pDraft, odoo: oDraft } = crearServicio({
        odooSearch: (model) => (model === 'account.move' ? [{ id: 702, state: 'draft' }] : undefined),
      });
      expect(await pDraft.resolverFacturaId(42)).toBe(702);
      expect(oDraft.executeMethod).toHaveBeenCalledWith(
        'account.move',
        'action_post',
        [702],
        undefined,
        expect.objectContaining({ allowed_company_ids: [1] }),
      );

      const { privado: pErr } = crearServicio({ odooSearch: (model) => (model === 'account.move' ? [] : undefined) });
      await expect(pErr.resolverFacturaId(42)).rejects.toThrow('La factura de la orden #42');
    });
  });

  describe('reintentos, eventos y errores', () => {
    it('handleStreamMessage ignora sin orderId y enruta reembolsos', async () => {
      const { service, dispararEvento, comprobanteRepo } = crearServicio();
      await service.onModuleInit();
      await dispararEvento('payment.completed', { status: 'completed' });
      expect(comprobanteRepo.rows).toHaveLength(0);

      await dispararEvento('payment.refunded', { ordenId: 42, paymentId: 7, reason: 'Reverso total' });
      expect(comprobanteRepo.rows.map((r: any) => r.tipo)).toContain('nota_credito');
    });

    it('listarPorOrden y reintentar cubren no encontrado, ya sincronizado y fallback', async () => {
      const { service, comprobanteRepo } = crearServicio({
        rows: [
          filaBase({ id: 1, tipo: 'factura_venta', estado: 'sincronizado', odooId: 700 }),
          filaBase({ id: 2, tipo: 'costo_venta', estado: 'fallido', intentos: 5, payload: { monto: 8 } }),
        ],
      });
      expect(await service.listarPorOrden(42)).toHaveLength(2);
      await expect(service.reintentar(42, 999)).rejects.toThrow('Comprobante #999');
      await expect(service.reintentar(99, 1)).rejects.toThrow('Comprobante #1');

      const yaSync = await service.reintentar(42, 1);
      expect(yaSync.estado).toBe('sincronizado');

      const fallbackRepo = comprobanteRepo.findOneBy.getMockImplementation();
      let llamadas = 0;
      comprobanteRepo.findOneBy.mockImplementation(async (where: any) => {
        if (where.id === 2) {
          llamadas++;
          if (llamadas === 1) return filaBase({ id: 2, tipo: 'costo_venta', estado: 'error', intentos: 1, payload: { monto: 8 } });
          return null;
        }
        return fallbackRepo ? fallbackRepo(where) : null;
      });
      const resultado = await service.reintentar(42, 2);
      expect(resultado.id).toBe(2);
    });

    it('sincronizarFila cubre early return, fallo máximo y error no-Error', async () => {
      const { privado, comprobanteRepo } = crearServicio({
        rows: [filaBase({ id: 5, tipo: 'raro', estado: 'pendiente', intentos: 4 })],
      });
      await privado.sincronizarFila(filaBase({ id: 99, estado: 'sincronizado' }));

      await privado.sincronizarFila(filaBase({ id: 5, tipo: 'raro', estado: 'pendiente', intentos: 4 }));
      const fila = comprobanteRepo.rows.find((r: any) => r.id === 5);
      expect(fila.estado).toBe('fallido');
      expect(fila.intentos).toBe(5);

      const { privado: p2, comprobanteRepo: repo2 } = crearServicio({
        rows: [filaBase({ id: 6, tipo: 'factura_venta', estado: 'pendiente', intentos: 0 })],
        odooExecute: (model) => {
          if (model === 'account.move') throw 'fallo-plano';
          return undefined;
        },
        odooCreate: (model, data) => {
          if (model === 'account.move' && data.move_type === 'entry') throw 'fallo-plano';
          return undefined;
        },
      });
      repo2.findOneBy.mockImplementation(async (where: any) => {
        if (where.id === 6) return null;
        return [...repo2.rows].find((r: any) => coincide(r, where)) ?? null;
      });
      await p2.sincronizarFila(
        filaBase({
          id: 6,
          tipo: 'factura_venta',
          estado: 'pendiente',
          intentos: 0,
          payload: { base: 100, impuesto: 10, total: 110, lineas: [] },
        }),
      );
      const fila2 = repo2.rows.find((r: any) => r.id === 6);
      expect(fila2.estado).toBe('error');
      expect(fila2.ultimoError).toContain('fallo-plano');
    });

    it('ejecutarComprobante lanza con tipo desconocido y reintentarPendientes captura errores', async () => {
      const { privado, comprobanteRepo } = crearServicio();
      await expect(privado.ejecutarComprobante(filaBase({ tipo: 'desconocido' }))).rejects.toThrow(
        'Tipo de comprobante desconocido',
      );
      comprobanteRepo.find.mockRejectedValueOnce(new Error('db caída'));
      await expect(privado.reintentarPendientes()).resolves.toBeUndefined();
    });
  });

  describe('ejecución directa por tipo: ramas existentes y errores', () => {
    it('emitirFactura reutiliza borrador/publicado, omite product_id nulo y falla sin orden', async () => {
      const payloadFactura = {
        base: 100, impuesto: 10, total: 110,
        lineas: [{ nombre: 'Libre', productOdooId: null, quantity: 1, priceUnit: 100 }],
      };

      const { privado: pDraft, odoo: oDraft } = crearServicio({
        odooSearch: (model) => (model === 'account.move' ? [{ id: 701, state: 'draft' }] : undefined),
      });
      expect(await pDraft.emitirFactura(filaBase({ payload: payloadFactura }))).toMatchObject({ odooId: 701 });
      expect(oDraft.executeMethod).toHaveBeenCalledWith('account.move', 'action_post', [701], undefined, expect.any(Object));

      const { privado: pPosted, odoo: oPosted } = crearServicio({
        odooSearch: (model) => (model === 'account.move' ? [{ id: 702, state: 'posted' }] : undefined),
      });
      expect(await pPosted.emitirFactura(filaBase({ payload: payloadFactura }))).toMatchObject({ odooId: 702 });
      expect(oPosted.executeMethod).not.toHaveBeenCalled();

      const { privado: pSinProducto, odoo: oSinProducto } = crearServicio();
      await pSinProducto.emitirFactura(filaBase({ payload: payloadFactura }));
      const data = oSinProducto.createRecord.mock.calls.find(([m]: any[]) => m === 'account.move')?.[1];
      expect(data.invoice_line_ids[0][2].product_id).toBeUndefined();

      const { privado: pSinOrden } = crearServicio({ orderRepo: { findOne: jest.fn(), findOneBy: jest.fn(async () => null) } });
      await expect(pSinOrden.emitirFactura(filaBase({ payload: payloadFactura }))).rejects.toThrow('Orden #42 no encontrada');
    });

    it('registrarCobro reutiliza pago existente, usa caja y falla si no lo localiza', async () => {
      const { privado: pExistente, odoo } = crearServicio({
        rows: [filaBase({ tipo: 'factura_venta', estado: 'sincronizado', odooId: 700 })],
        odooSearch: (model) => (model === 'account.payment' ? [{ id: 901 }] : undefined),
      });
      expect(
        await pExistente.registrarCobro(filaBase({ tipo: 'cobro', paymentId: 7, payload: { monto: 100, diario: 'cash', referencia: null } })),
      ).toMatchObject({ odooId: 901 });
      expect(odoo.createRecord).not.toHaveBeenCalled();

      const { privado: pCaja, odoo: oCaja } = crearServicio({
        rows: [filaBase({ tipo: 'factura_venta', estado: 'sincronizado', odooId: 700 })],
      });
      await pCaja.registrarCobro(
        filaBase({ tipo: 'cobro', paymentId: 7, payload: { monto: 100, diario: 'cash', referencia: null } }),
      );
      const wizard = oCaja.createRecord.mock.calls.find(([m]: any[]) => m === 'account.payment.register')?.[1];
      expect(wizard.journal_id).toBe(4);

      const { privado: pPerdido } = crearServicio({
        rows: [filaBase({ tipo: 'factura_venta', estado: 'sincronizado', odooId: 700 })],
        odooSearch: (model) => (model === 'account.payment' ? [] : undefined),
      });
      await expect(
        pPerdido.registrarCobro(filaBase({ tipo: 'cobro', paymentId: 7, payload: { monto: 100, diario: 'bank', referencia: null } })),
      ).rejects.toThrow('No se pudo localizar el cobro');
    });

    it('registrarIngresoEnvio reutiliza borrador/publicado y usa caja', async () => {
      const payload = { monto: 20, diario: 'bank' };
      const { privado: pDraft, odoo: oDraft } = crearServicio({
        odooSearch: (model) => (model === 'account.move' ? [{ id: 711, state: 'draft' }] : undefined),
      });
      expect(await pDraft.registrarIngresoEnvio(filaBase({ tipo: 'ingreso_envio', payload }))).toMatchObject({ odooId: 711 });
      expect(oDraft.executeMethod).toHaveBeenCalled();

      const { privado: pPosted, odoo: oPosted } = crearServicio({
        odooSearch: (model) => (model === 'account.move' ? [{ id: 712, state: 'posted' }] : undefined),
      });
      expect(await pPosted.registrarIngresoEnvio(filaBase({ tipo: 'ingreso_envio', payload }))).toMatchObject({ odooId: 712 });
      expect(oPosted.executeMethod).not.toHaveBeenCalled();

      const { privado: pCaja, odoo: oCaja } = crearServicio();
      await pCaja.registrarIngresoEnvio(filaBase({ tipo: 'ingreso_envio', payload: { monto: 15, diario: 'cash' } }));
      const lineas = oCaja.createRecord.mock.calls.find(([m]: any[]) => m === 'account.move')?.[1].line_ids;
      expect(lineas[0][2].account_id).toBe(110);
    });

    it('registrarCostoVenta y crearAsientoSimple cubren payload nulo y asientos existentes', async () => {
      const { privado: pNulo, odoo: oNulo } = crearServicio();
      await pNulo.registrarCostoVenta(filaBase({ tipo: 'costo_venta', payload: null }));
      const data = oNulo.createRecord.mock.calls.find(([m]: any[]) => m === 'account.move')?.[1];
      expect(data.line_ids[0][2].debit).toBe(0);

      const { privado: pDraft, odoo: oDraft } = crearServicio({
        odooSearch: (model) => (model === 'account.move' ? [{ id: 721, state: 'draft' }] : undefined),
      });
      expect(await pDraft.registrarCostoVenta(filaBase({ tipo: 'costo_venta', payload: { monto: 5 } }))).toMatchObject({ odooId: 721 });
      expect(oDraft.executeMethod).toHaveBeenCalled();

      const { privado: pPosted, odoo: oPosted } = crearServicio({
        odooSearch: (model) => (model === 'account.move' ? [{ id: 722, state: 'posted' }] : undefined),
      });
      expect(await pPosted.registrarCostoVenta(filaBase({ tipo: 'costo_venta', payload: { monto: 5 } }))).toMatchObject({ odooId: 722 });
      expect(oPosted.executeMethod).not.toHaveBeenCalled();
    });

    it('emitirNotaCredito cubre existentes borrador/publicada, creada publicada y error', async () => {
      const payload = { base: 100, motivo: 'Devolución' };
      const { privado: pDraft, odoo: oDraft } = crearServicio({
        rows: [filaBase({ tipo: 'factura_venta', estado: 'sincronizado', odooId: 700 })],
        odooSearch: (model) => (model === 'account.move' ? [{ id: 961, state: 'draft' }] : undefined),
      });
      expect(await pDraft.emitirNotaCredito(filaBase({ tipo: 'nota_credito', payload }))).toMatchObject({ odooId: 961 });
      expect(oDraft.executeMethod).toHaveBeenCalled();

      const { privado: pPosted } = crearServicio({
        rows: [filaBase({ tipo: 'factura_venta', estado: 'sincronizado', odooId: 700 })],
        odooSearch: (model) => (model === 'account.move' ? [{ id: 962, state: 'posted' }] : undefined),
      });
      expect(await pPosted.emitirNotaCredito(filaBase({ tipo: 'nota_credito', payload }))).toMatchObject({ odooId: 962 });

      const { privado: pCreadaPosted, odoo: oCreada } = crearServicio({
        rows: [filaBase({ tipo: 'factura_venta', estado: 'sincronizado', odooId: 700 })],
        odooSearch: (model, domain) => {
          if (model === 'account.move' && domain.some((d) => d[0] === 'move_type' && d[2] === 'out_refund')) {
            return [{ id: 963, state: 'posted' }];
          }
          return undefined;
        },
      });
      await pCreadaPosted.emitirNotaCredito(filaBase({ tipo: 'nota_credito', payload }));
      expect(oCreada.createRecord).not.toHaveBeenCalledWith('account.move.reversal', expect.anything(), expect.anything());

      const { privado: pSinNota } = crearServicio({
        rows: [filaBase({ tipo: 'factura_venta', estado: 'sincronizado', odooId: 700 })],
        odooSearch: (model, domain) =>
          model === 'account.move' && domain.some((d) => d[0] === 'move_type' && d[2] === 'out_refund')
            ? []
            : undefined,
      });
      await expect(pSinNota.emitirNotaCredito(filaBase({ tipo: 'nota_credito', payload }))).rejects.toThrow(
        'No se pudo localizar la nota de crédito',
      );
    });

    it('registrarReembolso cubre búsqueda en Odoo, existente, faltante y caja', async () => {
      const filaRef = filaBase({ tipo: 'reembolso_pago', paymentId: 7, payload: { monto: 100, diario: 'cash', referencia: null } });
      const { privado: pOdoo, odoo: oOdoo } = crearServicio({
        rows: [filaBase({ tipo: 'factura_venta', estado: 'sincronizado', odooId: 700 })],
        odooSearch: (model) => {
          if (model === 'account.move') return [{ id: 960 }];
          return undefined;
        },
      });
      const res = await pOdoo.registrarReembolso(filaRef);
      expect(res.model).toBe('account.payment');
      const wizard = oOdoo.createRecord.mock.calls.find(([m]: any[]) => m === 'account.payment.register')?.[1];
      expect(wizard.journal_id).toBe(4);

      const { privado: pExistente, odoo: oExist } = crearServicio({
        rows: [filaBase({ tipo: 'factura_venta', estado: 'sincronizado', odooId: 700 })],
        odooSearch: (model, domain) => {
          if (model === 'account.move') return [{ id: 960 }];
          if (model === 'account.payment') return [{ id: 902 }];
          return undefined;
        },
      });
      expect(await pExistente.registrarReembolso(filaRef)).toMatchObject({ odooId: 902 });
      expect(oExist.createRecord).not.toHaveBeenCalled();

      const { privado: pSinNota } = crearServicio({
        rows: [filaBase({ tipo: 'factura_venta', estado: 'sincronizado', odooId: 700 })],
        odooSearch: (model, domain) => {
          if (model === 'account.move') return [];
          return undefined;
        },
      });
      await expect(pSinNota.registrarReembolso(filaRef)).rejects.toThrow('La nota de crédito aún no está emitida');

      const { privado: pPerdido } = crearServicio({
        rows: [filaBase({ tipo: 'factura_venta', estado: 'sincronizado', odooId: 700 })],
        odooSearch: (model, domain) => {
          if (model === 'account.move') return [{ id: 960 }];
          if (model === 'account.payment') return [];
          return undefined;
        },
      });
      await expect(pPerdido.registrarReembolso(filaRef)).rejects.toThrow('No se pudo localizar el reembolso');
    });

    it('reversarIngresoEnvio y reversarCostoVenta cubren existentes, caja y payload nulo', async () => {
      const payload = { monto: 20, diario: 'cash' };
      const { privado: pDraft, odoo: oDraft } = crearServicio({
        odooSearch: (model) => (model === 'account.move' ? [{ id: 741, state: 'draft' }] : undefined),
      });
      expect(await pDraft.reversarIngresoEnvio(filaBase({ tipo: 'reverso_envio', paymentId: 7, payload }))).toMatchObject({ odooId: 741 });
      expect(oDraft.executeMethod).toHaveBeenCalled();

      const { privado: pPosted } = crearServicio({
        odooSearch: (model) => (model === 'account.move' ? [{ id: 742, state: 'posted' }] : undefined),
      });
      expect(await pPosted.reversarIngresoEnvio(filaBase({ tipo: 'reverso_envio', paymentId: 7, payload }))).toMatchObject({ odooId: 742 });

      const { privado: pCaja, odoo: oCaja } = crearServicio();
      await pCaja.reversarIngresoEnvio(filaBase({ tipo: 'reverso_envio', paymentId: 7, payload }));
      const lineas = oCaja.createRecord.mock.calls.find(([m]: any[]) => m === 'account.move')?.[1].line_ids;
      expect(lineas[1][2].account_id).toBe(110);

      const { privado: pCogs } = crearServicio();
      await pCogs.reversarCostoVenta(filaBase({ tipo: 'reverso_costo_venta', paymentId: 7, payload: null }));
      expect(pCogs).toBeDefined();
    });
  });

  describe('flujos completos con variantes', () => {
    it('procesarVenta cubre orden inexistente, sin pago, sin items, base cero y fallback de transactionId', async () => {
      const sinOrden = crearServicio({ order: null });
      await sinOrden.service.onModuleInit();
      await sinOrden.dispararEvento('payment.completed', { orderId: 42 });
      expect(sinOrden.comprobanteRepo.rows).toHaveLength(0);

      const sinPago = crearServicio({
        order: {
          id: 42, userId: 3, subtotal: 100, discountAmount: 0, shippingCost: 0, currency: '',
          metodoPago: null, items: null,
        },
        query: (sql) => (sql.includes('FROM payments') ? [] : undefined),
      });
      await sinPago.service.onModuleInit();
      await sinPago.dispararEvento('payment.completed', { orderId: 42 });
      expect(sinPago.comprobanteRepo.rows).toHaveLength(0);

      const sinPagoConEnvio = crearServicio({
        order: {
          id: 42, userId: 3, subtotal: 100, discountAmount: 0, shippingCost: 20, currency: 'CUP',
          metodoPago: null, items: [{ productId: 10, nombre: 'Camisa', price: 50, quantity: 2 }],
        },
        query: (sql) => {
          if (sql.includes('FROM payments')) return [];
          if (sql.includes('FROM products')) return [];
          return undefined;
        },
      });
      await sinPagoConEnvio.service.onModuleInit();
      await sinPagoConEnvio.dispararEvento('payment.completed', { orderId: 42 });
      expect(sinPagoConEnvio.comprobanteRepo.rows.map((r: any) => r.tipo).sort()).toEqual([
        'factura_venta', 'ingreso_envio',
      ]);
      const envio = sinPagoConEnvio.comprobanteRepo.rows.find((r: any) => r.tipo === 'ingreso_envio');
      expect(envio.payload.diario).toBe('cash');
      expect(envio.paymentId).toBeNull();

      const baseCero = crearServicio({
        order: {
          id: 42, userId: 3, subtotal: 10, discountAmount: 10, shippingCost: 0, currency: '',
          metodoPago: 'efectivo', items: [{ productId: 10, nombre: 'Camisa', price: 10, quantity: 1 }],
        },
        query: (sql) => (sql.includes('FROM products') ? [] : undefined),
      });
      await baseCero.service.onModuleInit();
      await baseCero.dispararEvento('payment.completed', { orderId: 42 });
      expect(baseCero.comprobanteRepo.rows).toHaveLength(0);

      const sinTransaccion = crearServicio({
        order: {
          id: 42, userId: 3, subtotal: 50, discountAmount: 0, shippingCost: 0, currency: 'CUP',
          metodoPago: 'efectivo', items: [{ productId: 10, nombre: 'Camisa', price: 50, quantity: 1 }],
        },
        query: (sql) => {
          if (sql.includes('FROM payments')) {
            return [{ id: 7, method: 'efectivo', enzona_transaction_id: null, status: 'completed' }];
          }
          if (sql.includes('FROM products')) return [{ id: 10, odoo_id: null, cost_price: 0 }];
          return undefined;
        },
      });
      await sinTransaccion.service.onModuleInit();
      await sinTransaccion.dispararEvento('payment.completed', { orderId: 42, transactionId: 'TX-EVENT' });
      const cobro = sinTransaccion.comprobanteRepo.rows.find((r: any) => r.tipo === 'cobro');
      expect(cobro.payload).toMatchObject({ diario: 'cash', referencia: 'TX-EVENT' });
      const factura = sinTransaccion.comprobanteRepo.rows.find((r: any) => r.tipo === 'factura_venta');
      expect(factura.payload.lineas[0].productOdooId).toBeNull();
      expect(sinTransaccion.comprobanteRepo.rows.some((r: any) => r.tipo === 'costo_venta')).toBe(false);
    });

    it('procesarReembolso cubre orden inexistente, pago por orden, pago nulo, base cero y motivo por defecto', async () => {
      const sinOrden = crearServicio({ order: null });
      await sinOrden.service.onModuleInit();
      await sinOrden.dispararEvento('payment.refunded', { orderId: 42, paymentId: 7 });
      expect(sinOrden.comprobanteRepo.rows).toHaveLength(0);

      const porOrden = crearServicio({
        order: {
          id: 42, userId: 3, subtotal: 100, discountAmount: 0, shippingCost: 0, currency: 'CUP',
          metodoPago: 'efectivo', items: [{ productId: 10, nombre: 'Camisa', price: 100, quantity: 1 }],
        },
        query: (sql) => {
          if (sql.includes('FROM payments')) {
            return [{ id: 7, method: 'transfermovil', enzona_transaction_id: null, status: 'refunded' }];
          }
          if (sql.includes('FROM products')) return [{ id: 10, odoo_id: null, cost_price: 0 }];
          return undefined;
        },
      });
      await porOrden.service.onModuleInit();
      await porOrden.dispararEvento('payment.refunded', { orderId: 42, transactionId: 'TX-REF' });
      const nota = porOrden.comprobanteRepo.rows.find((r: any) => r.tipo === 'nota_credito');
      expect(nota.payload.motivo).toBe('Reembolso orden #42');
      const reembolso = porOrden.comprobanteRepo.rows.find((r: any) => r.tipo === 'reembolso_pago');
      expect(reembolso.payload).toMatchObject({ diario: 'bank', referencia: 'TX-REF' });

      const pagoNulo = crearServicio({
        order: {
          id: 42, userId: 3, subtotal: 100, discountAmount: 0, shippingCost: 0, currency: '',
          metodoPago: null, items: [{ productId: 10, nombre: 'Camisa', price: 100, quantity: 1 }],
        },
        query: (sql) => {
          if (sql.includes('FROM payments')) return [];
          if (sql.includes('FROM products')) return [];
          return undefined;
        },
      });
      await pagoNulo.service.onModuleInit();
      await pagoNulo.dispararEvento('payment.refunded', { orderId: 42, paymentId: 9, reason: 'Manual' });
      const reembolsoSinPago = pagoNulo.comprobanteRepo.rows.find((r: any) => r.tipo === 'reembolso_pago');
      expect(reembolsoSinPago.paymentId).toBe(9);
      expect(reembolsoSinPago.payload.diario).toBe('cash');
      // Sin pago el cobro reembolsado no puede emitirse: el intento queda en error pero no explota el evento.
      expect(pagoNulo.comprobanteRepo.rows.some((r: any) => r.tipo === 'nota_credito')).toBe(true);

      const baseCero = crearServicio({
        order: {
          id: 42, userId: 3, subtotal: 10, discountAmount: 10, shippingCost: 0, currency: 'CUP',
          metodoPago: 'efectivo', items: [{ productId: 10, nombre: 'Camisa', price: 10, quantity: 1 }],
        },
        query: (sql) => (sql.includes('FROM products') ? [] : undefined),
      });
      await baseCero.service.onModuleInit();
      await baseCero.dispararEvento('payment.refunded', { orderId: 42, paymentId: 7 });
      expect(baseCero.comprobanteRepo.rows).toHaveLength(0);
    });
  });
});

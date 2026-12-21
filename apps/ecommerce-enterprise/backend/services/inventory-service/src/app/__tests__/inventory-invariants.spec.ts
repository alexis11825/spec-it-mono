import { DataSource, In, Repository } from 'typeorm';
import * as dotenv from 'dotenv';
import { InventorySyncService } from '../inventory-sync.service';
import { InventoryItem } from '../inventory-item.entity';
import { StockReservation } from '../stock-reservation.entity';
import { DlqMensaje } from '../dlq-mensaje.entity';

dotenv.config();

/**
 * Pruebas de las invariantes de stock contra PostgreSQL REAL.
 *
 * Requieren base de datos (no mocks) porque lo que se verifica es precisamente
 * el comportamiento atómico de las sentencias SQL concurrentes:
 *   1. Dos compras simultáneas de la última unidad → exactamente una reserva.
 *   2. Dos deducciones simultáneas sobre la última unidad → exactamente una
 *      confirma; la otra va a la DLQ (nunca se sobrevende en silencio).
 *   3. Una reserva vigente sobrevive al cron de sincronización y una deducción
 *      que Odoo aún no refleja no se resucita.
 *
 * Se ejecutan solo con `RUN_DB_TESTS=1`, porque escriben filas de prueba en la
 * base configurada por DB_* (y las limpian al terminar).
 */
const ejecutar = process.env.RUN_DB_TESTS === '1';
const describeDb = ejecutar ? describe : describe.skip;

const PRODUCTO_A = 990001;
const PRODUCTO_B = 990002;
const PRODUCTO_SYNC = 990003;
const ORDEN_A = 990101;
const ORDEN_B = 990102;

describeDb('Invariantes de stock (PostgreSQL real)', () => {
  let ds: DataSource;
  let service: InventorySyncService;
  let repo: Repository<InventoryItem>;
  let reservationRepo: Repository<StockReservation>;
  let dlqRepo: Repository<DlqMensaje>;
  let cb: any;
  let redis: any;
  let outbox: any;

  const processados = new Set<string>();
  const locks = new Set<string>();

  beforeAll(async () => {
    ds = new DataSource({
      type: 'postgres',
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT || 5432),
      username: process.env.DB_USERNAME || 'postgres',
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME || 'ecommerce',
      schema: process.env.DB_SCHEMA || 'public',
      entities: [InventoryItem, StockReservation, DlqMensaje],
      synchronize: false,
    });
    await ds.initialize();

    repo = ds.getRepository(InventoryItem);
    reservationRepo = ds.getRepository(StockReservation);
    dlqRepo = ds.getRepository(DlqMensaje);

    cb = {
      buscarRegistrosOdoo: async () => [],
      httpGet: async () => ({ data: [] }),
      httpPatch: async () => undefined,
    };
    redis = {
      get: async (k: string) => (processados.has(k) ? '1' : null),
      set: async (k: string) => {
        processados.add(k);
      },
      del: async (k: string) => {
        locks.delete(k);
      },
      setNx: async (k: string) => {
        if (locks.has(k)) return false;
        locks.add(k);
        return true;
      },
    };
    outbox = {
      guardar: async () => 'outbox',
      guardarTransaccional: async () => 'outbox',
    };

    service = new InventorySyncService(
      repo as any,
      reservationRepo as any,
      dlqRepo as any,
      ds,
      cb,
      redis,
      outbox,
      { get: (_k: string, d: unknown) => d } as any,
    );
  });

  afterAll(async () => {
    await limpiar();
    await ds?.destroy();
  });

  beforeEach(async () => {
    processados.clear();
    locks.clear();
    await limpiar();
    (service as any).updateProductStock = async () => undefined;
    (service as any).deducirConReintentosOdoo = async () => 'skipped';
  });

  async function limpiar(): Promise<void> {
    if (!ds?.isInitialized) return;
    await ds.query(
      `DELETE FROM stock_reservations WHERE order_id IN ($1, $2)`,
      [ORDEN_A, ORDEN_B],
    );
    await ds.query(
      `DELETE FROM inventory_items WHERE product_id IN ($1, $2, $3)`,
      [PRODUCTO_A, PRODUCTO_B, PRODUCTO_SYNC],
    );
    await ds.query(
      `DELETE FROM dlq_mensaje WHERE order_id IN ($1, $2)`,
      [ORDEN_A, ORDEN_B],
    );
  }

  it('dos reservas simultáneas de la última unidad: exactamente una gana', async () => {
    await repo.save(
      repo.create({
        productId: PRODUCTO_A,
        stockDisponible: 1,
        stockReservado: 0,
        stockMinimo: 0,
      }),
    );

    const qr1 = ds.createQueryRunner();
    const qr2 = ds.createQueryRunner();
    await Promise.all([qr1.connect(), qr2.connect()]);
    try {
      const [a, b] = await Promise.all([
        (service as any).reservarStockAtomico(qr1, PRODUCTO_A, 1),
        (service as any).reservarStockAtomico(qr2, PRODUCTO_A, 1),
      ]);
      expect([a, b].filter(Boolean)).toHaveLength(1);
    } finally {
      await qr1.release();
      await qr2.release();
    }

    const fila = await repo.findOneByOrFail({ productId: PRODUCTO_A });
    expect(fila.stockReservado).toBe(1);
  });

  it('dos pagos simultáneos sobre la última unidad: uno confirma y el otro va a la DLQ', async () => {
    // Estado de sobreventa: 2 unidades reservadas sobre 1 física.
    await repo.save(
      repo.create({
        productId: PRODUCTO_A,
        stockDisponible: 1,
        stockReservado: 2,
        stockMinimo: 0,
      }),
    );
    await reservationRepo.save([
      reservationRepo.create({ orderId: ORDEN_A, productId: PRODUCTO_A, quantity: 1, status: 'reserved' }),
      reservationRepo.create({ orderId: ORDEN_B, productId: PRODUCTO_A, quantity: 1, status: 'reserved' }),
    ]);

    await Promise.all([
      (service as any).handlePaymentCompleted({
        orderId: ORDEN_A,
        transactionId: 'tx-a',
        status: 'completed',
        items: [{ productId: PRODUCTO_A, quantity: 1 }],
      }),
      (service as any).handlePaymentCompleted({
        orderId: ORDEN_B,
        transactionId: 'tx-b',
        status: 'completed',
        items: [{ productId: PRODUCTO_A, quantity: 1 }],
      }),
    ]);

    const fila = await repo.findOneByOrFail({ productId: PRODUCTO_A });
    expect(fila.stockDisponible).toBe(0);

    const deducidas = await reservationRepo.count({
      where: { status: 'deducted', orderId: In([ORDEN_A, ORDEN_B]) },
    });
    expect(deducidas).toBe(1);

    const enDlq = await dlqRepo.count({
      where: {
        tipo: 'stock_oversold',
        estado: 'pendiente',
        orderId: In([ORDEN_A, ORDEN_B]),
      },
    });
    expect(enDlq).toBe(1);
  });

  it('una reserva vigente y el delta pendiente sobreviven a la sincronización con Odoo', async () => {
    await repo.save(
      repo.create({
        productId: PRODUCTO_SYNC,
        stockDisponible: 4,
        stockReservado: 2,
        stockPendienteOdoo: 1,
        stockMinimo: 0,
      }),
    );

    (service as any).getAl4LocationId = async () => 10;
    cb.buscarRegistrosOdoo = async () => [
      { product_id: [700003], quantity: 5, inventory_quantity: 5 },
    ];
    cb.httpGet = async () => ({ data: [{ id: PRODUCTO_SYNC, odooId: 700003 }] });

    await service.syncWithOdoo();

    const fila = await repo.findOneByOrFail({ productId: PRODUCTO_SYNC });
    // 5 (Odoo) − 1 (deducción local aún no reflejada) = 4
    expect(fila.stockDisponible).toBe(4);
    // La reserva vigente no se toca nunca.
    expect(fila.stockReservado).toBe(2);
    expect(fila.stockPendienteOdoo).toBe(1);
  });
});

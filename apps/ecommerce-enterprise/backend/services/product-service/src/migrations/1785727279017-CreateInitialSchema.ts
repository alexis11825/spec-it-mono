import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateInitialSchema1785727279017 implements MigrationInterface {
  name = 'CreateInitialSchema1785727279017';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ── Users ───────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS users (
        id              SERIAL PRIMARY KEY,
        nombre          VARCHAR(100) NOT NULL,
        apellido        VARCHAR(100),
        telefono        VARCHAR(30),
        avatar          VARCHAR(500),
        direcciones     JSONB,
        moneda_preferida VARCHAR(10),
        idioma_preferido VARCHAR(10),
        notificaciones_email   BOOLEAN DEFAULT true,
        notificaciones_ordenes BOOLEAN DEFAULT true,
        email           VARCHAR(255) NOT NULL UNIQUE,
        password_hash   VARCHAR(255) NOT NULL,
        refresh_token_hash TEXT,
        activo          BOOLEAN DEFAULT true,
        rol             VARCHAR(20) DEFAULT 'usuario',
        created_at      TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at      TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        version         INTEGER DEFAULT 1
      )
    `);

    // ── Revoked Tokens ──────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS revoked_tokens (
        id          SERIAL PRIMARY KEY,
        token       VARCHAR(500) NOT NULL,
        expires_at  TIMESTAMP NOT NULL,
        created_at  TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_revoked_tokens_token ON revoked_tokens(token)`,
    );

    // ── Products ────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS products (
        id          SERIAL PRIMARY KEY,
        odoo_id     INT UNIQUE,
        codigo      VARCHAR(64),
        nombre      VARCHAR(200) NOT NULL,
        descripcion TEXT NOT NULL,
        precio      DECIMAL(12,2) NOT NULL,
        currency    VARCHAR(3) DEFAULT 'CUP',
        stock       INTEGER DEFAULT 0,
        imagen      TEXT,
        categoria   VARCHAR(100),
        etiqueta    VARCHAR(20),
        calificacion DECIMAL(3,2),
        activo      BOOLEAN DEFAULT true,
        created_at  TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at  TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        version     INTEGER DEFAULT 1
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_products_categoria ON products(categoria)`,
    );

    // ── Exchange Rates ──────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS exchange_rates (
        id          SERIAL PRIMARY KEY,
        from_currency VARCHAR(3) NOT NULL,
        to_currency   VARCHAR(3) NOT NULL,
        rate          DECIMAL(18,8) NOT NULL,
        created_at    TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at    TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        version       INTEGER DEFAULT 1,
        CONSTRAINT idx_exchange_rates_pair UNIQUE (from_currency, to_currency)
      )
    `);

    // ── Reviews (Resenas) ───────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS resenas (
        id            SERIAL PRIMARY KEY,
        product_id    INT NOT NULL REFERENCES products(id),
        usuario_id    INT NOT NULL,
        nombre_usuario VARCHAR(100) NOT NULL,
        calificacion  SMALLINT NOT NULL,
        comentario     TEXT NOT NULL,
        created_at     TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_resenas_product_id ON resenas(product_id)`,
    );

    // ── Orders ───────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS orders (
        id              SERIAL PRIMARY KEY,
        user_id         INT NOT NULL,
        total           DECIMAL(12,2) NOT NULL,
        currency        VARCHAR(3) DEFAULT 'CUP',
        status          VARCHAR(20) DEFAULT 'draft',
        direccion_envio JSONB,
        tipo_envio      VARCHAR(20) DEFAULT 'domicilio',
        punto_recogida_id INT,
        metodo_pago     VARCHAR(50),
        notas           TEXT,
        coupon_code     VARCHAR(50),
        discount_percent DECIMAL(5,2) DEFAULT 0,
        discount_amount DECIMAL(12,2) DEFAULT 0,
        free_shipping   BOOLEAN DEFAULT false,
        subtotal        DECIMAL(12,2) DEFAULT 0,
        created_at      TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at      TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        version         INTEGER DEFAULT 1
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id)`,
    );

    // ── Order Items ─────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS order_items (
        id          SERIAL PRIMARY KEY,
        order_id    INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        product_id  INT NOT NULL,
        nombre      VARCHAR(200),
        price       DECIMAL(12,2) NOT NULL,
        currency    VARCHAR(3) DEFAULT 'CUP',
        quantity    INTEGER NOT NULL,
        created_at  TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      )
    `);

    // ── Coupons ─────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS coupons (
        id              SERIAL PRIMARY KEY,
        code            VARCHAR(50) NOT NULL UNIQUE,
        discount_percent DECIMAL(5,2) NOT NULL,
        description     TEXT,
        active          BOOLEAN DEFAULT true,
        usage_limit     INT,
        used_count      INTEGER DEFAULT 0,
        valid_from      TIMESTAMP WITH TIME ZONE,
        valid_until     TIMESTAMP WITH TIME ZONE,
        min_order_amount DECIMAL(12,2) DEFAULT 0,
        free_shipping    BOOLEAN DEFAULT false,
        created_at       TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at       TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_coupons_code ON coupons(code)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_coupons_active ON coupons(active)`,
    );

    // ── Pickup Locations ────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS pickup_locations (
        id        SERIAL PRIMARY KEY,
        nombre    VARCHAR(150) NOT NULL,
        direccion VARCHAR(250) NOT NULL,
        municipio VARCHAR(100) NOT NULL,
        provincia VARCHAR(100) NOT NULL,
        activo    BOOLEAN DEFAULT true,
        horario   VARCHAR(150),
        telefono  VARCHAR(20),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      )
    `);

    // ── Payments ────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS payments (
        id                      SERIAL PRIMARY KEY,
        order_id                INT NOT NULL,
        amount                  DECIMAL(12,2) NOT NULL,
        currency                VARCHAR(3) DEFAULT 'CUP',
        method                  VARCHAR(50),
        status                  VARCHAR(20) DEFAULT 'pending',
        idempotency_key         VARCHAR(100) UNIQUE,
        enzona_transaction_id   VARCHAR(100),
        qr_code                 TEXT,
        redirect_url            TEXT,
        metadata                JSONB,
        verification_reference  VARCHAR(100),
        verified_by             VARCHAR(100),
        verified_at             TIMESTAMP WITH TIME ZONE,
        webhook_received_at      TIMESTAMP WITH TIME ZONE,
        created_at              TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at              TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        version                 INTEGER DEFAULT 1
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_payments_order_id ON payments(order_id)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status)`,
    );

    // ── Webhook Events ──────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS webhook_events (
        id                  SERIAL PRIMARY KEY,
        transaction_id      VARCHAR(100) NOT NULL,
        status              VARCHAR(20) NOT NULL,
        order_id            INT,
        payload             JSONB,
        signature_valid     BOOLEAN DEFAULT false,
        processing_time_ms  INT,
        error_message       TEXT,
        intentos            INTEGER DEFAULT 0,
        dead_lettered_at    TIMESTAMP WITH TIME ZONE,
        created_at          TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_webhook_events_transaction ON webhook_events(transaction_id)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_webhook_events_status ON webhook_events(status)`,
    );

    // ── Inventory Items ─────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS inventory_items (
        id                SERIAL PRIMARY KEY,
        product_id        INT NOT NULL UNIQUE,
        stock_disponible  INTEGER DEFAULT 0,
        stock_reservado   INTEGER DEFAULT 0,
        stock_minimo      INTEGER DEFAULT 0,
        odoo_synced_at    TIMESTAMP WITH TIME ZONE,
        created_at        TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at        TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        version           INTEGER DEFAULT 1
      )
    `);

    // ── Stock Reservations ──────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS stock_reservations (
        id          SERIAL PRIMARY KEY,
        order_id    INT NOT NULL,
        product_id  INT NOT NULL,
        quantity    INTEGER NOT NULL,
        status      VARCHAR(20) DEFAULT 'reserved',
        created_at  TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        version     INTEGER DEFAULT 1
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_stock_reservations_order ON stock_reservations(order_id)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_stock_reservations_product ON stock_reservations(product_id)`,
    );

    // ── Notifications ───────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS notifications (
        id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tipo              VARCHAR(20) DEFAULT 'email',
        destinatario      VARCHAR NOT NULL,
        asunto            VARCHAR NOT NULL,
        cuerpo            TEXT NOT NULL,
        status            VARCHAR(20) DEFAULT 'pending',
        intentos          INTEGER DEFAULT 0,
        error             VARCHAR,
        "dedupKey"        VARCHAR,
        "enviadoEn"       TIMESTAMP WITH TIME ZONE,
        "deadLetteredEn"  TIMESTAMP WITH TIME ZONE,
        "creadoEn"        TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        "actualizadoEn"   TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        version           INTEGER DEFAULT 1
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_notifications_status ON notifications(status)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_notifications_destinatario ON notifications(destinatario)`,
    );

    // ── Outbox Mensaje ──────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS outbox_mensaje (
        id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        canal             VARCHAR NOT NULL,
        payload           TEXT NOT NULL,
        "creadoEn"        TIMESTAMP NOT NULL DEFAULT NOW(),
        publicado         BOOLEAN NOT NULL DEFAULT false,
        "publicadoEn"     TIMESTAMP WITH TIME ZONE,
        "deadLettered"    BOOLEAN NOT NULL DEFAULT false,
        "deadLetteredEn"  TIMESTAMP WITH TIME ZONE,
        intentos          INTEGER NOT NULL DEFAULT 0,
        "ultimoError"     VARCHAR
      )
    `);

    // ── Evento Auditoria ────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS evento_auditoria (
        id          VARCHAR(64) PRIMARY KEY,
        timestamp   TIMESTAMP NOT NULL,
        accion      VARCHAR(64) NOT NULL,
        recurso     VARCHAR(128) NOT NULL,
        "usuarioId" INT,
        email       VARCHAR(255),
        ip          VARCHAR(45),
        detalles    JSONB,
        resultado   VARCHAR(16) NOT NULL
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_auditoria_accion ON evento_auditoria(accion)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_auditoria_usuario ON evento_auditoria("usuarioId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_auditoria_timestamp ON evento_auditoria(timestamp)`,
    );

    // ── Seed: Exchange rates ────────────────────────────────────
    await queryRunner.query(`
      INSERT INTO exchange_rates (from_currency, to_currency, rate)
      VALUES
        ('CUP', 'MLC', 0.00833333),
        ('MLC', 'CUP', 120.00000000),
        ('CUP', 'USD', 0.00833333),
        ('USD', 'CUP', 120.00000000)
      ON CONFLICT (from_currency, to_currency) DO NOTHING
    `);

    // ── Seed: Coupons ──────────────────────────────────────────
    // BIENVENIDO10, AHORRO20 y ENVIOGRATIS deben coincidir con los códigos
    // que ofrece el frontend; el descuento se valida en el servidor al crear la orden.
    await queryRunner.query(`
      INSERT INTO coupons (code, discount_percent, description, active, usage_limit, free_shipping)
      VALUES
        ('BIENVENIDA10', 10.00, '10% de descuento para nuevos usuarios', true, 100, false),
        ('BIENVENIDO10', 10.00, '10% de descuento de bienvenida',        true, 100, false),
        ('AHORRO20',     20.00, '20% de descuento especial',             true,  50, false),
        ('VERANO20',     20.00, '20% de descuento de verano',            true,  50, false),
        ('PRIMA5',        5.00, '5% de descuento para primeros clientes', true, 200, false),
        ('ENVIOGRATIS',   0.00, 'Envío gratuito',                        true, 100, true),
        ('ESPECIAL15',   15.00, '15% de descuento especial',             true,  30, false)
      ON CONFLICT (code) DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS evento_auditoria CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS outbox_mensaje CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS notifications CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS stock_reservations CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS inventory_items CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS webhook_events CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS payments CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS pickup_locations CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS coupons CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS order_items CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS orders CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS resenas CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS exchange_rates CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS products CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS revoked_tokens CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS users CASCADE`);
  }
}

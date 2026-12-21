import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Crea el modelo de roles y permisos granulares del panel (M8):
 *   permissions      → catálogo módulo × acción (productos:ver, pedidos:editar, …)
 *   roles            → roles del panel (name, displayName, isSystem)
 *   role_permissions → N:M entre roles y permisos
 *
 * Precarga 4 roles del sistema con su conjunto de permisos:
 *   - admin            (Administrador Total) — todos los permisos
 *   - gestor_tienda    (Gestor de Tienda)    — operativa completa salvo roles/ajustes críticos
 *   - editor_contenido (Editor de Contenido) — catálogo y reseñas, sin borrar
 *   - solo_lectura     (Solo Lectura)        — únicamente `ver`
 *
 * Los identificadores camelCase van entre comillas dobles: Postgres pliega a
 * minúsculas los no citados y TypeORM usa la naming strategy por defecto.
 *
 * Idempotente: ON CONFLICT DO NOTHING en las tres tablas.
 */
export class CreateRolesYPermissions1785761000000 implements MigrationInterface {
  name = 'CreateRolesYPermissions1785761000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ── Catálogo de permisos ───────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS permissions (
        id          SERIAL PRIMARY KEY,
        module      VARCHAR(50) NOT NULL,
        action      VARCHAR(50) NOT NULL,
        description VARCHAR(200),
        "isSystem"  BOOLEAN NOT NULL DEFAULT FALSE,
        created_at  TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at  TIMESTAMP NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_permissions_module_action UNIQUE (module, action)
      )
    `);

    // ── Roles del panel ────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS roles (
        id           SERIAL PRIMARY KEY,
        name         VARCHAR(50) NOT NULL UNIQUE,
        "displayName" VARCHAR(100) NOT NULL,
        description  TEXT,
        "isSystem"   BOOLEAN NOT NULL DEFAULT FALSE,
        created_at   TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at   TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `);

    // ── N:M roles ↔ permisos ───────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS role_permissions (
        role_id       INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
        permission_id INTEGER NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
        PRIMARY KEY (role_id, permission_id)
      )
    `);

    // ── Seed: catálogo de permisos ─────────────────────────────
    await queryRunner.query(`
      INSERT INTO permissions (module, action, description, "isSystem")
      SELECT v.module, v.action, v.description, TRUE
        FROM (VALUES
          ('productos',     'ver',      'Ver productos'),
          ('productos',     'crear',    'Crear productos'),
          ('productos',     'editar',   'Editar productos y precios'),
          ('productos',     'eliminar', 'Eliminar productos'),
          ('pedidos',       'ver',      'Ver pedidos'),
          ('pedidos',       'crear',    'Crear pedidos'),
          ('pedidos',       'editar',   'Editar pedidos y cambiar su estado'),
          ('pedidos',       'eliminar', 'Eliminar pedidos'),
          ('pedidos',       'exportar', 'Exportar pedidos a CSV'),
          ('usuarios',      'ver',      'Ver usuarios del panel y clientes'),
          ('usuarios',      'crear',    'Invitar usuarios al panel'),
          ('usuarios',      'editar',   'Editar usuarios, roles y accesos'),
          ('usuarios',      'eliminar', 'Eliminar usuarios'),
          ('usuarios',      'exportar', 'Exportar clientes a CSV'),
          ('configuracion', 'ver',      'Ver los ajustes de la tienda'),
          ('configuracion', 'crear',    'Crear ajustes de la tienda'),
          ('configuracion', 'editar',   'Editar los ajustes de la tienda'),
          ('configuracion', 'eliminar', 'Eliminar ajustes de la tienda'),
          ('auditoria',     'ver',      'Consultar el registro de auditoría'),
          ('auditoria',     'crear',    'Registrar eventos de auditoría'),
          ('auditoria',     'editar',   'Editar eventos de auditoría'),
          ('auditoria',     'eliminar', 'Eliminar eventos de auditoría'),
          ('inventario',    'ver',      'Ver el inventario'),
          ('inventario',    'crear',    'Crear registros de inventario'),
          ('inventario',    'editar',   'Ajustar el inventario'),
          ('inventario',    'eliminar', 'Eliminar registros de inventario'),
          ('envios',        'ver',      'Ver zonas y métodos de envío'),
          ('envios',        'crear',    'Crear zonas y puntos de recogida'),
          ('envios',        'editar',   'Editar zonas y puntos de recogida'),
          ('envios',        'eliminar', 'Eliminar zonas y puntos de recogida'),
          ('cupones',       'ver',      'Ver cupones'),
          ('cupones',       'crear',    'Crear cupones'),
          ('cupones',       'editar',   'Editar cupones'),
          ('cupones',       'eliminar', 'Eliminar cupones'),
          ('resenas',       'ver',      'Ver reseñas'),
          ('resenas',       'crear',    'Crear reseñas'),
          ('resenas',       'editar',   'Moderar reseñas'),
          ('resenas',       'eliminar', 'Eliminar reseñas')
        ) AS v(module, action, description)
      ON CONFLICT (module, action) DO NOTHING
    `);

    // ── Seed: roles del sistema ────────────────────────────────
    await queryRunner.query(`
      INSERT INTO roles (name, "displayName", description, "isSystem")
      VALUES
        ('admin',            'Administrador Total', 'Acceso completo al panel, incluida la gestión de roles y accesos.', TRUE),
        ('gestor_tienda',    'Gestor de Tienda',    'Gestiona pedidos, catálogo, inventario, envíos y cupones. Sin gestión de roles.', TRUE),
        ('editor_contenido', 'Editor de Contenido', 'Edita el catálogo y modera reseñas. No puede eliminar productos ni pedidos.', TRUE),
        ('solo_lectura',     'Solo Lectura',        'Puede consultar todos los módulos del panel, sin modificar nada.', TRUE)
      ON CONFLICT (name) DO NOTHING
    `);

    // ── Seed: permisos por rol ─────────────────────────────────

    // admin → todos
    await queryRunner.query(`
      INSERT INTO role_permissions (role_id, permission_id)
      SELECT r.id, p.id FROM roles r CROSS JOIN permissions p
       WHERE r.name = 'admin'
      ON CONFLICT DO NOTHING
    `);

    // solo_lectura → únicamente `ver`
    await queryRunner.query(`
      INSERT INTO role_permissions (role_id, permission_id)
      SELECT r.id, p.id FROM roles r CROSS JOIN permissions p
       WHERE r.name = 'solo_lectura' AND p.action = 'ver'
      ON CONFLICT DO NOTHING
    `);

    // editor_contenido → catálogo y reseñas (sin eliminar); consulta ajustes y cupones
    await queryRunner.query(`
      INSERT INTO role_permissions (role_id, permission_id)
      SELECT r.id, p.id FROM roles r CROSS JOIN permissions p
       WHERE r.name = 'editor_contenido'
         AND (
           (p.module IN ('productos', 'resenas') AND p.action IN ('ver', 'crear', 'editar'))
           OR (p.module IN ('configuracion', 'cupones') AND p.action = 'ver')
         )
      ON CONFLICT DO NOTHING
    `);

    // gestor_tienda → operativa completa; roles y ajustes sin eliminar
    await queryRunner.query(`
      INSERT INTO role_permissions (role_id, permission_id)
      SELECT r.id, p.id FROM roles r CROSS JOIN permissions p
       WHERE r.name = 'gestor_tienda'
         AND (
           (p.module IN ('pedidos', 'productos', 'inventario', 'envios', 'cupones')
             AND p.action IN ('ver', 'crear', 'editar', 'eliminar'))
           OR (p.module = 'pedidos' AND p.action = 'exportar')
           OR (p.module = 'resenas' AND p.action IN ('ver', 'editar', 'eliminar'))
           OR (p.module IN ('usuarios', 'auditoria') AND p.action = 'ver')
           OR (p.module = 'configuracion' AND p.action IN ('ver', 'editar'))
         )
      ON CONFLICT DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS role_permissions`);
    await queryRunner.query(`DROP TABLE IF EXISTS roles`);
    await queryRunner.query(`DROP TABLE IF EXISTS permissions`);
  }
}

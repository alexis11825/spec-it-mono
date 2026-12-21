import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Añade el módulo `conciliacion` al catálogo de permisos del panel (M9) y lo
 * liga a los roles del sistema.
 *
 * Permisos:
 *   - conciliacion:ver      → consultar el historial y el detalle de corridas
 *   - conciliacion:crear    → subir el Excel y ejecutar la conciliación
 *   - conciliacion:exportar → descargar el .xlsx de diferencias
 *
 * Roles:
 *   - admin          → los tres
 *   - solo_lectura   → ver
 *   - gestor_tienda  → ver, crear, exportar
 *   - editor_contenido → ver (consulta la conciliación para apoyo operativo)
 *
 * Idempotente: ON CONFLICT DO NOTHING.
 */
export class AddPermissionConciliacion1785901200000 implements MigrationInterface {
  name = 'AddPermissionConciliacion1785901200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO permissions (module, action, description, "isSystem")
      SELECT v.module, v.action, v.description, TRUE
        FROM (VALUES
          ('conciliacion', 'ver',      'Ver el historial y el detalle de conciliaciones'),
          ('conciliacion', 'crear',    'Subir el Excel de EnZona y ejecutar la conciliación'),
          ('conciliacion', 'exportar', 'Exportar las diferencias a Excel')
        ) AS v(module, action, description)
      ON CONFLICT (module, action) DO NOTHING
    `);

    // admin → los tres
    await queryRunner.query(`
      INSERT INTO role_permissions (role_id, permission_id)
      SELECT r.id, p.id FROM roles r CROSS JOIN permissions p
       WHERE r.name = 'admin' AND p.module = 'conciliacion'
      ON CONFLICT DO NOTHING
    `);

    // solo_lectura → ver
    await queryRunner.query(`
      INSERT INTO role_permissions (role_id, permission_id)
      SELECT r.id, p.id FROM roles r CROSS JOIN permissions p
       WHERE r.name = 'solo_lectura' AND p.module = 'conciliacion' AND p.action = 'ver'
      ON CONFLICT DO NOTHING
    `);

    // gestor_tienda → ver, crear, exportar
    await queryRunner.query(`
      INSERT INTO role_permissions (role_id, permission_id)
      SELECT r.id, p.id FROM roles r CROSS JOIN permissions p
       WHERE r.name = 'gestor_tienda' AND p.module = 'conciliacion'
      ON CONFLICT DO NOTHING
    `);

    // editor_contenido → ver
    await queryRunner.query(`
      INSERT INTO role_permissions (role_id, permission_id)
      SELECT r.id, p.id FROM roles r CROSS JOIN permissions p
       WHERE r.name = 'editor_contenido' AND p.module = 'conciliacion' AND p.action = 'ver'
      ON CONFLICT DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM role_permissions WHERE permission_id IN (
        SELECT id FROM permissions WHERE module = 'conciliacion'
      )
    `);
    await queryRunner.query(`DELETE FROM permissions WHERE module = 'conciliacion'`);
  }
}
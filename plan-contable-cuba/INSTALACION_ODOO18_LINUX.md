# Instalación de Odoo 18 + módulos OCA contables + l10n_cu en Linux

Script: `setup-odoo18-linux.sh` (generado el 2026-12-27, basado en la instalación
hecha en Windows el 2026-12-26 y en los errores encontrados y corregidos).

## Qué hace

Un único script idempotente que, sobre un servidor Linux limpio (Ubuntu/Debian):

1. **Dependencias del sistema**: apt + wkhtmltopdf (para PDFs).
2. **PostgreSQL**: crea el usuario `odoo` si no existe.
3. **Usuario del sistema** `odoo` y directorios (`/opt/odoo18`).
4. **Odoo 18 Community**: clona la rama `18.0`, crea el venv, instala
   `requirements.txt` + `openupgradelib` (mis_builder) + `ofxparse`
   (account_statement_import_ofx) + `python-dateutil` (account_asset_management).
5. **29 módulos OCA** (rama 18.0), cada uno del repo correcto:
   - `account-financial-reporting`: account_financial_report, account_tax_balance, partner_statement
   - `account-financial-tools`: account_asset_management, account_fiscal_year, account_move_fiscal_year, account_fiscal_month, account_journal_lock_date, account_lock_to_date, account_lock_date_update, account_journal_restrict_mode, account_move_name_sequence
   - `account-closing`: account_fiscal_year_closing, account_fiscal_year_closing_range
   - `bank-statement-import`: account_statement_import_base, account_statement_import_file, account_statement_import_ofx, account_statement_import_camt, account_statement_import_camt54, account_statement_import_sheet_file, account_statement_import_file_reconcile_oca
   - `account-reconcile`: account_statement_base, account_reconcile_model_oca, account_reconcile_oca
   - `mis-builder`: mis_builder, mis_builder_budget
   - `reporting-engine`: report_xlsx, report_xlsx_helper
   - `server-ux`: date_range
6. **Módulo l10n_cu** (Plan Contable Cubano, formato Odoo 18):
   `__manifest__.py`, `models/template_cu.py` (decoradores `@template`),
   CSVs `account.account-cu.csv` (36 cuentas), `account.tax-cu.csv`
   (ITBIS 10% venta/compras, 14 columnas con repartition lines) y
   `account.tax.group-cu.csv`.
7. **`odoo.conf`** con `addons_path = <server>/odoo/addons,<oca-addons>,<custom-addons>`
   (con backup previo si ya existía el archivo).
8. **Base de datos** `odoo`: backup si ya existe; inicialización con
   `-i account --without-demo=all`.
9. **Instalación** de los 29 módulos OCA + `l10n_cu` con
   `-i ... --no-http --stop-after-init`.
10. **Aplicación de la plantilla `cu`** a la empresa actual vía
    `env['account.chart.template'].try_loading('cu', company)`, fijando antes
    país `CU` y moneda `CUP`; guarda contra recargar si ya está aplicada
    (para no borrar movimientos).
11. **Servicio systemd** `odoo.service` (lo crea si no existe), inicio y espera
    de HTTP 200 en `/web/login`.
12. **Verificación final** automática: chart=`cu`, CUP, ≥36 cuentas con código,
    ≥2 impuestos, diarios y módulos contables.

## Uso

```bash
chmod +x setup-odoo18-linux.sh
sudo ./setup-odoo18-linux.sh
```

Variables opcionales (valores por defecto):

| Variable | Default | Significado |
|---|---|---|
| `ODOO_USER` | `odoo` | usuario Linux de Odoo |
| `ODOO_HOME` | `/opt/odoo18` | directorio base |
| `ODOO_CONF` | `/etc/odoo.conf` | ruta del conf |
| `ODOO_DB` | `odoo` | nombre de la base |
| `ODOO_PORT` | `8069` | puerto HTTP |
| `PG_USER` | `odoo` | usuario PostgreSQL |
| `COMPANY_NAME` | `My Company` | (referencia; el script usa `env.company`) |

Ejemplo:

```bash
sudo ODOO_DB=contabilidad ODOO_PORT=8069 ./setup-odoo18-linux.sh
```

## Requisitos

- Ubuntu 22.04/24.04 o Debian equivalente, x86_64, root (sudo).
- Salida a Internet (GitHub para Odoo y OCA, apt, PyPI, wkhtmltopdf).
- Puerto 8069 libre. PostgreSQL puede estar ya instalado (el script lo instala si no).
- ~4 GB de disco.

## Después de instalar

1. Entrar a `http://<servidor>:8069` y crear el usuario administrador (o usar
   `-d odoo -i base --stop-after-init` con el wizard web).
2. **Cambiar `admin_passwd`** en `/etc/odoo.conf` (viene como `admin`): es la
   contraseña maestra de gestión de bases de datos.
3. Ajustar `list_db = False` y `db_password` si el servidor es público, y
   poner Nginx + certificado detrás si aplica.
4. El diario bancario `BNK1` y el de caja `CSH1` apuntan a cuentas genéricas:
   asignar la cuenta bancaria real (1110 "Bancos - Cuenta corriente") en
   *Contabilidad → Configuración → Diarios*.
5. El respaldo previo de la BD (si ya existía) queda en
   `/opt/odoo18/backups/pre_setup_*.dump`; restaurar con
   `sudo -u odoo pg_restore -d odoo --clean <archivo>`.

## Errores de la instalación Windows y cómo el script los evita

| Error encontrado (2026-12-26) | Cómo lo evita el script |
|---|---|
| XML de `account.account.template` de Odoo 16/17 no funciona en 18 | Todo el módulo se genera en formato Python+CSV con `@template('cu')`; no se usa XML |
| `External ID not found: l10n_cu.cu_account_1200` al cargar XML | Los CSV usan `cu_account_*` como id y la plantilla los mapea en `_get_..._data` |
| Tipos de cuenta inválidos (`equity_inventory`, `income_activity`) | Se usan tipos válidos de Odoo 18: `equity_unaffected`, `income`, `expense_*`, `asset_*`, `liability_*` |
| `company_id` no existe en `account.account` en Odoo 18 | Búsquedas sin filtro company (Odoo filtra por entorno) |
| `code` no existe en `account.account` (es `code_store`) | Se lee `code_store` con fallback a `code` |
| Campos traducidos jsonb (`name` es dict) | `get_name()` extrae `en_US`/`es_ES`/primer valor |
| `type_tax` no existe en `account.tax` | No se usa; se usa `type_tax_use` |
| `account.move.action_draft` no existe en Odoo 18 | La verificación no usa acciones de UI; solo lectura |
| Emojis/acentos rompen consola (cp1252) | `PYTHONIOENCODING=utf-8` y salida a archivo |
| `account_statement_import_*` tiene otro nombre en 18.0 | Lista con los nombres reales de 18.0 |
| Módulos que no existen en OCA 18.0 (account_report_xlsx, account_period_lock, account_move_autonumber, account_asset, etc.) | Se usan sus equivalentes reales o se documentan como no disponibles |
| El repo OCA correcto de cada módulo no es obvio (p.ej. `account_reconcile_oca` está en `account-reconcile`) | Mapeo exacto verificado contra la API de GitHub (rama 18.0) |
| Instalar los módulos OCA en la BD `ecommerce` (era la de la app, no de Odoo) | El script usa solo `ODOO_DB` (default `odoo`) y lo documenta |
| Permisos de servicio en Windows (UAC) | En Linux se crea y usa el unit systemd como root |
| `try_loading` con BD demo borra contabilidad | En BD nueva se ejecuta con `--without-demo=all`; si `chart_template == 'cu'` no se recarga |

## Revertir

- BD: `sudo -u odoo pg_restore -d odoo --clean /opt/odoo18/backups/pre_setup_*.dump`.
- Config: el backup de `/etc/odoo.conf` es `/etc/odoo.conf.bak-<fecha>`.
- Módulos: desinstalar desde Odoo y quitar la carpeta correspondiente de
  `/opt/odoo18/oca-addons` o `/opt/odoo18/custom-addons/l10n_cu`.

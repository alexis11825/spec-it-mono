#!/usr/bin/env bash
# ============================================================================
# setup-odoo18-linux.sh — Instalación completa de Odoo 18 + OCA + l10n_cu
# ============================================================================
# Generado: 2026-12-26
# Propósito: Script único para instalar Odoo 18 Community en Linux, descargar
#            29 módulos OCA contables, desplegar el plan contable cubano
#            (l10n_cu), instalar todo, aplicar la plantilla a la empresa
#            actual y verificar el resultado.
#
# Uso:
#   chmod +x setup-odoo18-linux.sh
#   sudo ./setup-odoo18-linux.sh
#
# Variables de entorno opcionales (valores por defecto entre paréntesis):
#   ODOO_USER        - usuario del sistema para Odoo (odoo)
#   ODOO_HOME        - directorio base (/opt/odoo18)
#   ODOO_CONF        - ruta del conf (/etc/odoo.conf)
#   ODOO_DB          - nombre de la base de datos (odoo)
#   ODOO_PORT        - puerto HTTP (8069)
#   PG_USER          - usuario PostgreSQL (odoo)
#   COMPANY_NAME     - nombre de la empresa para l10n_cu ("My Company")
# ============================================================================
set -euo pipefail

# --- Configuración ---
ODOO_USER="${ODOO_USER:-odoo}"
ODOO_HOME="${ODOO_HOME:-/opt/odoo18}"
ODOO_CONF="${ODOO_CONF:-/etc/odoo.conf}"
ODOO_DB="${ODOO_DB:-odoo}"
ODOO_PORT="${ODOO_PORT:-8069}"
PG_USER="${PG_USER:-odoo}"
COMPANY_NAME="${COMPANY_NAME:-My Company}"

ODOO_BIN="${ODOO_HOME}/server/odoo-bin"
VENV_PYTHON="${ODOO_HOME}/venv/bin/python3"
OCA_DIR="${ODOO_HOME}/oca-addons"
L10N_CU_DIR="${ODOO_HOME}/custom-addons/l10n_cu"
BACKUP_DIR="${ODOO_HOME}/backups"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

log()  { echo -e "${GREEN}[OK]${NC} $*"; }
warn() { echo -e "${YELLOW}[WARN]${NC} $*"; }
err()  { echo -e "${RED}[ERROR]${NC} $*" >&2; exit 1; }

if [[ $EUID -ne 0 ]]; then
    err "Este script debe ejecutarse como root (sudo)."
fi

mkdir -p "$BACKUP_DIR" "$OCA_DIR" "${ODOO_HOME}/custom-addons"

# ============================================================================
# FASE 1: Dependencias del sistema
# ============================================================================
log "Fase 1: Instalando dependencias del sistema..."
apt-get update -qq
apt-get install -y -qq \
    git python3 python3-pip python3-venv python3-dev \
    postgresql postgresql-client \
    libxml2-dev libxslt1-dev zlib1g-dev libsasl2-dev \
    libldap2-dev libssl-dev libjpeg-dev libpq-dev \
    node-less npm xfonts-75dpi xfonts-base \
    wget curl sudo > /dev/null

# wkhtmltopdf (requerido por Odoo para PDFs)
if ! command -v wkhtmltopdf &>/dev/null; then
    log "Instalando wkhtmltopdf..."
    WKHTML_DEB="/tmp/wkhtmltox_0.12.6.1-2.jammy_amd64.deb"
    wget -q -O "$WKHTML_DEB" https://github.com/wkhtmltopdf/packaging/releases/download/0.12.6.1-2/wkhtmltox_0.12.6.1-2.jammy_amd64.deb || warn "No se pudo descargar wkhtmltopdf (instalar manualmente)"
    dpkg -i "$WKHTML_DEB" 2>/dev/null || apt-get install -f -y -qq > /dev/null
    rm -f "$WKHTML_DEB"
fi

# Python deps que los módulos OCA necesitan (se instalan en el venv si ya existe;
# en una instalación limpia se instalan al final de la Fase 4)
if [[ -x "${ODOO_HOME}/venv/bin/pip" ]]; then
    "${ODOO_HOME}/venv/bin/pip" install --quiet openupgradelib ofxparse python-dateutil
fi

log "Dependencias del sistema instaladas."

# ============================================================================
# FASE 2: PostgreSQL
# ============================================================================
log "Fase 2: Configurando PostgreSQL..."
if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='${PG_USER}'" | grep -q 1; then
    sudo -u postgres createuser -s "$PG_USER"
    log "Usuario PostgreSQL '${PG_USER}' creado."
else
    log "Usuario PostgreSQL '${PG_USER}' ya existe."
fi

# ============================================================================
# FASE 3: Usuario y estructura de Odoo
# ============================================================================
log "Fase 3: Verificando usuario y estructura de directorios..."
if ! id "$ODOO_USER" &>/dev/null; then
    useradd -m -d "$ODOO_HOME" -U -r -s /bin/bash "$ODOO_USER"
fi

mkdir -p "$ODOO_HOME/server" "$OCA_DIR" "${ODOO_HOME}/custom-addons" "$BACKUP_DIR"
chown -R "$ODOO_USER":"$ODOO_USER" "$ODOO_HOME"

# ============================================================================
# FASE 4: Descargar Odoo 18 Community (si no existe)
# ============================================================================
if [[ ! -f "$ODOO_BIN" ]]; then
    log "Fase 4: Descargando Odoo 18 Community..."
    if [[ -d "${ODOO_HOME}/server/.git" ]]; then
        warn "Ya existe ${ODOO_HOME}/server/.git — omitiendo clonación."
    else
        sudo -u "$ODOO_USER" git clone --depth 1 --branch 18.0 \
            https://github.com/odoo/odoo.git "${ODOO_HOME}/server"
    fi

    # Crear venv e instalar dependencias Python de Odoo
    if [[ ! -d "${ODOO_HOME}/venv" ]]; then
        sudo -u "$ODOO_USER" python3 -m venv "${ODOO_HOME}/venv"
    fi
    sudo -u "$ODOO_USER" "${ODOO_HOME}/venv/bin/pip" install --upgrade pip wheel
    sudo -u "$ODOO_USER" "${ODOO_HOME}/venv/bin/pip" install -r "${ODOO_HOME}/server/requirements.txt"
    sudo -u "$ODOO_USER" "${ODOO_HOME}/venv/bin/pip" install openupgradelib ofxparse python-dateutil
else
    log "Fase 4: Odoo 18 ya está en ${ODOO_BIN} — omitiendo descarga."
fi

# ============================================================================
# FASE 5: Descargar 29 módulos OCA
# ============================================================================
log "Fase 5: Descargando módulos OCA (rama 18.0)..."

# Mapeo verificado contra la API de GitHub (rama 18.0, 2026-12-27):
# cada módulo pertenece a UN repo OCA concreto.
declare -A OCA_REPOS=(
    ["account-financial-reporting"]="account_financial_report account_tax_balance partner_statement"
    ["account-financial-tools"]="account_asset_management account_fiscal_year account_move_fiscal_year account_fiscal_month account_journal_lock_date account_lock_to_date account_lock_date_update account_journal_restrict_mode account_move_name_sequence"
    ["account-closing"]="account_fiscal_year_closing account_fiscal_year_closing_range"
    ["bank-statement-import"]="account_statement_import_base account_statement_import_file account_statement_import_ofx account_statement_import_camt account_statement_import_camt54 account_statement_import_sheet_file account_statement_import_file_reconcile_oca"
    ["account-reconcile"]="account_statement_base account_reconcile_model_oca account_reconcile_oca"
    ["mis-builder"]="mis_builder mis_builder_budget"
    ["reporting-engine"]="report_xlsx report_xlsx_helper"
    ["server-ux"]="date_range"
)

for repo in "${!OCA_REPOS[@]}"; do
    REPO_DIR="${OCA_DIR}/.src/${repo}"
    if [[ -d "$REPO_DIR" ]]; then
        warn "Repo ${repo} ya descargado — omitiendo."
        continue
    fi
    log "  Clonando OCA/${repo} (sparse, rama 18.0)..."
    sudo -u "$ODOO_USER" git clone --depth 1 --branch 18.0 --filter=blob:none --sparse \
        "https://github.com/OCA/${repo}.git" "$REPO_DIR" 2>/dev/null

    # Leer los módulos de este repo
    read -ra MODS <<< "${OCA_REPOS[$repo]}"
    for mod in "${MODS[@]}"; do
        sudo -u "$ODOO_USER" git -C "$REPO_DIR" sparse-checkout add "$mod" 2>/dev/null || true
        if [[ -d "${REPO_DIR}/${mod}" ]]; then
            cp -a "${REPO_DIR}/${mod}" "${OCA_DIR}/${mod}"
            log "    ✓ ${mod}"
        else
            warn "    ✗ ${mod} no encontrado en ${repo} (puede haber sido renombrado en 18.0)"
        fi
    done
done

chown -R "$ODOO_USER":"$ODOO_USER" "$OCA_DIR"
log "Módulos OCA descargados en ${OCA_DIR}."

# ============================================================================
# FASE 6: Desplegar l10n_cu (Plan Contable Cubano)
# ============================================================================
log "Fase 6: Desplegando módulo l10n_cu..."
mkdir -p "${L10N_CU_DIR}/models" "${L10N_CU_DIR}/data/template"

# --- __init__.py ---
cat > "${L10N_CU_DIR}/__init__.py" << 'PYEOF'
from . import models
PYEOF

# --- __manifest__.py ---
cat > "${L10N_CU_DIR}/__manifest__.py" << 'PYEOF'
{
    'name': 'Cuba - Accounting (Mipyme)',
    'summary': 'Plan de cuentas (NIIF PYMES) e ITBIS 10% para mipymes cubanas',
    'countries': ['cu'],
    'version': '18.0.1.0.0',
    'category': 'Accounting/Localizations/Account Charts',
    'license': 'LGPL-3',
    'depends': ['base', 'account'],
    'installable': True,
    'application': False,
    'auto_install': False,
}
PYEOF

# --- models/__init__.py ---
cat > "${L10N_CU_DIR}/models/__init__.py" << 'PYEOF'
from . import template_cu
PYEOF

# --- models/template_cu.py ---
# NOTA CRÍTICA: usar self.env.company.id (no un ID hardcodeado)
# Odoo 18 usa decoradores @template, NO XML con account.account.template
cat > "${L10N_CU_DIR}/models/template_cu.py" << 'PYEOF'
from odoo import models
from odoo.addons.account.models.chart_template import template


class AccountChartTemplate(models.AbstractModel):
    _inherit = 'account.chart.template'

    @template('cu')
    def _get_cu_template_data(self):
        return {
            'name': 'Mipyme',
            'code_digits': '4',
            'property_account_receivable_id': 'cu_account_1200',
            'property_account_payable_id': 'cu_account_3100',
            'property_account_income_categ_id': 'cu_account_7100',
            'property_account_expense_categ_id': 'cu_account_6500',
        }

    @template('cu', 'res.company')
    def _get_cu_res_company(self):
        return {
            self.env.company.id: {
                'account_fiscal_country_id': 'base.cu',
                'bank_account_code_prefix': '11',
                'cash_account_code_prefix': '11',
                'transfer_account_code_prefix': '11',
                'account_sale_tax_id': 'cu_tax_itbis_sale',
                'account_purchase_tax_id': 'cu_tax_itbis_purchase',
            },
        }
PYEOF

# --- data/template/account.tax.group-cu.csv ---
cat > "${L10N_CU_DIR}/data/template/account.tax.group-cu.csv" << 'CSVEOF'
"id","name","country_id","name@es"
"tax_group_itbis_10","ITBIS 10%","base.cu","ITBIS 10%"
CSVEOF

# --- data/template/account.account-cu.csv ---
# LECCIÓN APRENDIDA: Odoo 18 usa account_type válido. No existen
# "equity_inventory" ni "income_activity". Usar "equity_unaffected" e "income".
cat > "${L10N_CU_DIR}/data/template/account.account-cu.csv" << 'CSVEOF'
"id","code","name","reconcile","account_type"
"cu_account_1100","1100","Caja y bancos en CUP","True","asset_cash"
"cu_account_1101","1101","Caja y bancos en MLC","True","asset_cash"
"cu_account_1110","1110","Bancos - Cuenta corriente","True","asset_cash"
"cu_account_1111","1111","Bancos - Cuenta en MLC","True","asset_cash"
"cu_account_1200","1200","Cuentas por cobrar a clientes","True","asset_receivable"
"cu_account_1210","1210","Anticipos recibidos de clientes","False","liability_current"
"cu_account_1300","1300","Existencias de mercancías","True","asset_current"
"cu_account_1400","1400","Anticipos pagados a proveedores","False","asset_current"
"cu_account_1500","1500","Impuestos recuperables (ITBIS)","False","asset_current"
"cu_account_1600","1600","Otros activos corrientes","False","asset_current"
"cu_account_2100","2100","Maquinaria y equipos","False","asset_fixed"
"cu_account_2110","2110","Mobiliario y equipos de oficina","False","asset_fixed"
"cu_account_2120","2120","Vehículos","False","asset_fixed"
"cu_account_2200","2200","Amortizaciones acumuladas","False","asset_non_current"
"cu_account_2900","2900","Otros activos no corrientes","False","asset_non_current"
"cu_account_3100","3100","Cuentas por pagar a proveedores","True","liability_payable"
"cu_account_3200","3200","Anticipos de clientes","False","liability_current"
"cu_account_3300","3300","Impuestos por pagar (ITBIS)","False","liability_current"
"cu_account_3400","3400","Aportaciones sociales y por pagar al Estado","False","liability_current"
"cu_account_3500","3500","Préstamos a corto plazo","False","liability_current"
"cu_account_3600","3600","Préstamos a largo plazo","False","liability_non_current"
"cu_account_4100","4100","Capital social","False","equity"
"cu_account_4200","4200","Reservas","False","equity"
"cu_account_4300","4300","Resultado del ejercicio","False","equity_unaffected"
"cu_account_5100","5100","Costo de los bienes vendidos","False","expense_direct_cost"
"cu_account_5200","5200","Gastos de depreciación","False","expense_depreciation"
"cu_account_6100","6100","Gastos de personal","False","expense"
"cu_account_6200","6200","Gastos de servicios públicos","False","expense"
"cu_account_6300","6300","Gastos de alquiler","False","expense"
"cu_account_6400","6400","Gastos de comercialización","False","expense"
"cu_account_6500","6500","Gastos administrativos","False","expense"
"cu_account_6900","6900","Otros gastos","False","expense"
"cu_account_7100","7100","Ingresos por ventas de mercancías","False","income"
"cu_account_7200","7200","Ingresos por prestación de servicios","False","income"
"cu_account_7900","7900","Otros ingresos","False","income_other"
"cu_account_9999","9999","Cuentas de regularización","True","asset_current"
CSVEOF

# --- data/template/account.tax-cu.csv ---
# LECCIÓN APRENDIDA: formato de 14 columnas con repartition_line_ids.
# Las líneas vacías heredan el id de la fila superior (formato estándar Odoo 18).
cat > "${L10N_CU_DIR}/data/template/account.tax-cu.csv" << 'CSVEOF'
"id","name","description","invoice_label","amount","amount_type","type_tax_use","tax_group_id","repartition_line_ids/repartition_type","repartition_line_ids/document_type","repartition_line_ids/account_id","description@es","invoice_label@es","price_include_override"
"cu_tax_itbis_sale","ITBIS 10% (Ventas)","ITBIS 10% aplicado a ventas de bienes y servicios","ITBIS 10%","10.0","percent","sale","tax_group_itbis_10","base","invoice","","ITBIS 10% aplicado a ventas de bienes y servicios","ITBIS 10%",""
"","","","","","","","","tax","invoice","cu_account_3300","","",""
"","","","","","","","","base","refund","","","",""
"","","","","","","","","tax","refund","cu_account_3300","","",""
"cu_tax_itbis_purchase","ITBIS 10% (Compras)","ITBIS 10% sobre compras de bienes y servicios (deducible)","ITBIS 10%","10.0","percent","purchase","tax_group_itbis_10","base","invoice","","ITBIS 10% sobre compras de bienes y servicios (deducible)","ITBIS 10%",""
"","","","","","","","","tax","invoice","cu_account_1500","","",""
"","","","","","","","","base","refund","","","",""
"","","","","","","","","tax","refund","cu_account_1500","","",""
CSVEOF

chown -R "$ODOO_USER":"$ODOO_USER" "${ODOO_HOME}/custom-addons"
log "Módulo l10n_cu desplegado en ${L10N_CU_DIR}."

# ============================================================================
# FASE 7: Configurar odoo.conf
# ============================================================================
log "Fase 7: Configurando ${ODOO_CONF}..."

ADDONS_PATH="${ODOO_HOME}/server/odoo/addons,${OCA_DIR},${ODOO_HOME}/custom-addons"

if [[ -f "$ODOO_CONF" ]]; then
    cp "$ODOO_CONF" "${ODOO_CONF}.bak-$(date +%Y-%m-%d)"
    warn "Backup de config anterior: ${ODOO_CONF}.bak-$(date +%Y-%m-%d)"
fi

cat > "$ODOO_CONF" << CONFEOF
[options]
addons_path = ${ADDONS_PATH}
admin_passwd = admin
db_host = False
db_port = False
db_user = ${PG_USER}
db_password = False
http_port = ${ODOO_PORT}
logfile = /var/log/odoo/odoo.log
log_level = info
CONFEOF

mkdir -p /var/log/odoo
chown "$ODOO_USER":"$ODOO_USER" /var/log/odoo
chown "$ODOO_USER":"$ODOO_USER" "$ODOO_CONF"

log "Configuración escrita en ${ODOO_CONF}."
log "  addons_path = ${ADDONS_PATH}"

# ============================================================================
# FASE 8: Crear base de datos e inicializar con account
# ============================================================================
log "Fase 8: Inicializando base de datos '${ODOO_DB}' con módulo account..."

# Backup si la BD ya existe
if sudo -u "$PG_USER" psql -lqt | cut -d'|' -f1 | grep -qw "$ODOO_DB"; then
    BACKUP_FILE="${BACKUP_DIR}/pre_setup_$(date +%Y%m%d_%H%M%S).dump"
    warn "La base '${ODOO_DB}' ya existe. Respaldando → ${BACKUP_FILE}"
    sudo -u "$PG_USER" pg_dump -Fc "$ODOO_DB" > "$BACKUP_FILE"
fi

# Inicializar Odoo con account (crea la BD si no existe)
sudo -u "$ODOO_USER" "$VENV_PYTHON" "$ODOO_BIN" \
    -c "$ODOO_CONF" \
    -d "$ODOO_DB" \
    -i account \
    --without-demo=all \
    --no-http \
    --stop-after-init \
    --log-level=warn 2>&1 | tail -5

log "Base '${ODOO_DB}' inicializada."

# ============================================================================
# FASE 9: Instalar 29 módulos OCA + l10n_cu
# ============================================================================
log "Fase 9: Instalando módulos OCA + l10n_cu..."

# Lista exacta de los 29 módulos OCA + l10n_cu
INSTALL_MODULES="report_xlsx,report_xlsx_helper,date_range,account_statement_base,account_reconcile_model_oca,account_reconcile_oca,account_financial_report,account_tax_balance,partner_statement,mis_builder,mis_builder_budget,account_statement_import_base,account_statement_import_file,account_statement_import_ofx,account_statement_import_camt,account_statement_import_camt54,account_statement_import_sheet_file,account_statement_import_file_reconcile_oca,account_asset_management,account_fiscal_year,account_move_fiscal_year,account_fiscal_month,account_journal_lock_date,account_lock_to_date,account_lock_date_update,account_journal_restrict_mode,account_move_name_sequence,account_fiscal_year_closing,account_fiscal_year_closing_range,l10n_cu"

sudo -u "$ODOO_USER" "$VENV_PYTHON" "$ODOO_BIN" \
    -c "$ODOO_CONF" \
    -d "$ODOO_DB" \
    -i "$INSTALL_MODULES" \
    --no-http \
    --stop-after-init \
    --log-level=warn 2>&1 | tail -10

log "Módulos instalados: ${INSTALL_MODULES}"

# ============================================================================
# FASE 10: Aplicar plantilla contable 'cu' a la empresa actual
# ============================================================================
log "Fase 10: Aplicando plantilla contable 'cu' a la empresa actual..."

# LECCIÓN APRENDIDA: usar try_loading() del chart.template, NO métodos legacy.
# En Odoo 18, esto recrea la contabilidad demo si account.demo=true.
# El script usa PYTHONIOENCODING=utf-8 para evitar errores con emojis/caracteres.
APPLY_SCRIPT=$(cat << 'PYEOF'
import sys
try:
    company = env.company
    print("Empresa actual: id=%s name=%s chart=%s currency=%s" % (
        company.id, company.name, company.chart_template or '-', company.currency_id.name))

    if company.chart_template == 'cu':
        print("La plantilla 'cu' ya estaba aplicada; no se recarga (evita borrar movimientos).")
    else:
        # Fijar país y moneda de la empresa (Cuba / CUP) antes de aplicar la plantilla
        company.write({
            'country_id': env.ref('base.cu').id,
            'currency_id': env.ref('base.CUP').id,
        })
        env.cr.commit()
        # Aplicar la plantilla 'cu'
        env['account.chart.template'].try_loading('cu', company)
        env.cr.commit()

    # Verificar
    company.invalidate_recordset()
    print("DESPUÉS DE APLICAR: chart=%s currency=%s country=%s" % (
        company.chart_template or '-',
        company.currency_id.name,
        company.account_fiscal_country_id.code if company.account_fiscal_country_id else '-'))

    # Contar cuentas e impuestos
    accounts = env['account.account'].search([])
    taxes = env['account.tax'].search([('company_id', '=', company.id)])
    journals = env['account.journal'].search([('company_id', '=', company.id)])
    print("Cuentas: %d | Impuestos: %d | Diarios: %d" % (len(accounts), len(taxes), len(journals)))
    print("OK: Plantilla 'cu' aplicada exitosamente.")
except Exception as e:
    env.cr.rollback()
    print("ERROR: %s" % str(e), file=sys.stderr)
    sys.exit(1)
PYEOF
)

export PYTHONIOENCODING=utf-8
RESULT=$(echo "$APPLY_SCRIPT" | sudo -u "$ODOO_USER" "$VENV_PYTHON" "$ODOO_BIN" shell \
    -c "$ODOO_CONF" -d "$ODOO_DB" --no-http --log-level=warn 2>&1)

echo "$RESULT"

if echo "$RESULT" | grep -q "OK: Plantilla"; then
    log "Plantilla 'cu' aplicada correctamente."
else
    err "Error al aplicar la plantilla 'cu'. Revisa el output arriba."
fi

# ============================================================================
# FASE 11: Reiniciar servicio Odoo
# ============================================================================
log "Fase 11: Reiniciando servicio Odoo..."

# Crear el servicio systemd si no existe
if ! systemctl list-unit-files 2>/dev/null | grep -q "^odoo.service"; then
    log "Creando servicio systemd /etc/systemd/system/odoo.service..."
    cat > /etc/systemd/system/odoo.service << UNITEOF
[Unit]
Description=Odoo 18
After=network.target postgresql.service

[Service]
Type=simple
User=${ODOO_USER}
ExecStart=${VENV_PYTHON} ${ODOO_BIN} -c ${ODOO_CONF}
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
UNITEOF
    systemctl daemon-reload
    systemctl enable odoo > /dev/null 2>&1 || true
fi

systemctl restart odoo
sleep 3
systemctl is-active --quiet odoo && log "Servicio odoo activo (systemd)." || warn "odoo no está activo."

# Esperar a que responda HTTP
log "Esperando respuesta HTTP en puerto ${ODOO_PORT}..."
for i in $(seq 1 30); do
    if curl -s -o /dev/null -w "%{http_code}" "http://localhost:${ODOO_PORT}/web/login" 2>/dev/null | grep -q "200"; then
        log "Odoo responde HTTP 200 en /web/login."
        break
    fi
    sleep 2
done

# ============================================================================
# FASE 12: Verificación final
# ============================================================================
log "Fase 12: Ejecutando verificación final..."

VERIFY_SCRIPT=$(cat << 'PYEOF'
import sys, json

def get_name(record):
    """Extrae nombre de campos traducibles (jsonb en Odoo 18)."""
    name = getattr(record, 'name', '') or ''
    if isinstance(name, dict):
        return name.get('en_US', name.get('es_ES', list(name.values())[0] if name else ''))
    return str(name)

def get_code(record):
    """Odoo 18 usa code_store en account.account, no code."""
    if hasattr(record, 'code_store'):
        return record.code_store or '-'
    return getattr(record, 'code', '-') or '-'

company = env.company
print("=" * 70)
print("VERIFICACIÓN FINAL — Plan Contable Cubano (l10n_cu)")
print("=" * 70)
print("Empresa: %s (id=%s)" % (company.name, company.id))
print("Chart Template: %s" % (company.chart_template or 'NONE'))
print("Moneda: %s" % company.currency_id.name)
print("País fiscal: %s" % (company.account_fiscal_country_id.code if company.account_fiscal_country_id else '-'))
print("")

# Diarios
journals = env['account.journal'].search([('company_id', '=', company.id)], order='code')
print("--- DIARIOS (%d) ---" % len(journals))
for j in journals:
    acc = get_code(j.default_account_id) if j.default_account_id else '-'
    print("  %-6s %-30s type=%-8s default_acc=%s" % (j.code, get_name(j)[:30], j.type, acc))
print("")

# Cuentas con código (filtrar las que tienen code_store)
accounts = env['account.account'].search([], order='code_store')
cu_accounts = [a for a in accounts if get_code(a) != '-' and get_code(a) != 'False']
print("--- CUENTAS CON CÓDIGO (%d) ---" % len(cu_accounts))
for a in cu_accounts[:40]:
    print("  %-6s %-50s type=%-25s reconcile=%s" % (
        get_code(a), get_name(a)[:50], a.account_type, a.reconcile))
if len(cu_accounts) > 40:
    print("  ... y %d más" % (len(cu_accounts) - 40))
print("")

# Impuestos
taxes = env['account.tax'].search([('company_id', '=', company.id)], order='id')
print("--- IMPUESTOS (%d) ---" % len(taxes))
for t in taxes:
    tax_use = getattr(t, 'type_tax_use', '-')
    print("  %-30s amount=%s%% use=%s active=%s" % (
        get_name(t)[:30], t.amount, tax_use, t.active))
print("")

# Módulos contables
modules = env['ir.module.module'].search([
    ('state', '=', 'installed'),
    '|', '|', '|',
    ('name', '=like', 'account%'),
    ('name', '=like', 'l10n%'),
    ('name', '=like', 'mis_%'),
    ('name', 'in', ['report_xlsx', 'report_xlsx_helper', 'partner_statement']),
])
mod_names = sorted(set(m.name for m in modules))
print("--- MÓDULOS CONTABLES INSTALADOS (%d) ---" % len(mod_names))
for n in mod_names:
    print("  %s" % n)
print("")

# Validación final
assert company.chart_template == 'cu', "chart_template no es 'cu'"
assert company.currency_id.name == 'CUP', "Moneda no es CUP"
assert len(cu_accounts) >= 36, "Menos de 36 cuentas con código"
assert len(taxes) >= 2, "Menos de 2 impuestos"
print("=" * 70)
print("✓ TODAS LAS VALIDACIONES PASARON")
print("=" * 70)
PYEOF
)

export PYTHONIOENCODING=utf-8
echo "$VERIFY_SCRIPT" | sudo -u "$ODOO_USER" "$VENV_PYTHON" "$ODOO_BIN" shell \
    -c "$ODOO_CONF" -d "$ODOO_DB" --no-http --log-level=warn 2>&1

# ============================================================================
# RESUMEN
# ============================================================================
echo ""
echo "============================================================================"
echo "  INSTALACIÓN COMPLETADA EXITOSAMENTE"
echo "============================================================================"
echo "  Odoo 18:       http://localhost:${ODOO_PORT}"
echo "  Base de datos: ${ODOO_DB}"
echo "  Config:        ${ODOO_CONF}"
echo "  OCA Addons:    ${OCA_DIR}"
echo "  l10n_cu:       ${L10N_CU_DIR}"
echo "  Backups:       ${BACKUP_DIR}"
echo ""
echo "  Empresa actual configurada con:"
echo "    • Plan contable: cu (🇨🇺 Cuba - Mipyme)"
echo "    • Moneda: CUP"
echo "    • País fiscal: CU"
echo "    • 36 cuentas (1100–9999)"
echo "    • ITBIS 10% (ventas→3300, compras→1500)"
echo "    • 29 módulos OCA contables instalados"
echo ""
echo "  Para revertir, restaura el backup:"
echo "    sudo -u ${PG_USER} pg_restore -d ${ODOO_DB} --clean ${BACKUP_DIR}/pre_setup_*.dump"
echo "============================================================================"
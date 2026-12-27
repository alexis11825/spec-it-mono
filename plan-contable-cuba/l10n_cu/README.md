# l10n_cu — Cuba - Mipyme (Odoo 18)

Módulo de localización contable para mipymes cubanas: plan de cuentas tipo NIIF PYMES
(36 cuentas) e ITBIS 10% (venta y compra), definido como plantilla contable de Odoo 18
(`account.chart.template`), igual que los `l10n_*` oficiales.

## Estructura (formato Odoo 18)

```
l10n_cu/
├── __init__.py
├── __manifest__.py           → categoría Accounting/Localizations/Account Charts, countries ['cu']
├── data/template/
│   ├── account.account-cu.csv      → 36 cuentas de la plantilla
│   ├── account.tax.group-cu.csv    → grupo ITBIS 10% (país base.cu)
│   └── account.tax-cu.csv          → ITBIS 10% venta y compra
└── models/
    ├── __init__.py
    └── template_cu.py        → @template('cu') y @template('cu','res.company'):
                                nombre "Cuba - Mipyme", code_digits 4, cuentas por defecto
                                (1200/3100/7100/6500), país fiscal CU y prefijos 11.
```

> Odoo 16/17 usaban registros XML `account.account.template` / `account.tax.template`
> y `account.chart.template` como modelo normal. En Odoo 18 las localizaciones se definen
> con CSV en `data/template/` y funciones Python `@template(...)`; este módulo ya fue
> migrado a ese formato.

## Instalación

La carpeta `l10n_cu` debe estar dentro de un directorio del `addons_path` de Odoo
(en este proyecto: `D:\spec-it-mono\plan-contable-cuba` ya está en `addons_path`).

```bat
D:\Odoo18\python\python.exe D:\Odoo18\server\odoo-bin -c D:\Odoo18\server\odoo.conf ^
  -d odoo -i l10n_cu --no-http --stop-after-init
```

En UI: *Aplicaciones → Actualizar lista de aplicaciones* → buscar **Cuba - Accounting (Mipyme)**
e instalar.

## Uso

- **Empresa nueva:** al crear la empresa, el selector *Chart of Accounts* ofrece
  **🇨🇺 Cuba - Mipyme** (se filtra por país Cuba; si la empresa no es de Cuba, elige Cuba o
  selecciónalo en la lista).
- **Empresa existente:** instalar el módulo NO cambia el plan contable actual. Para aplicar
  la plantilla, la empresa debe estar sin contabilidad previa (o cargarla desde
  *Contabilidad → Configuración → Plan de cuentas* / un plan vacío):
  ```python
  # odoo-bin shell -c odoo.conf -d <bd>
  env['account.chart.template'].try_loading('cu', env.company)
  env.cr.commit()
  ```

## Contenido

| Dato | Valor |
|---|---|
| Cuentas | 36: caja/bancos CUP y MLC (1100-1111), por cobrar 1200, por pagar 3100, existencias 1300, ITBIS recuperable 1500 / por pagar 3300, activos fijos 2100-2200, patrimonio 4100-4300, costos 5100-5200, gastos 6xxx, ingresos 7xxx, regularización 9999 |
| ITBIS venta | 10% (type_tax_use=sale), cuenta de impuesto 3300 |
| ITBIS compra | 10% deducible (type_tax_use=purchase), cuenta de impuesto 1500 |
| Grupo de impuesto | ITBIS 10% (base.cu) |
| Cuentas por defecto | Cliente/cobrar 1200, proveedor/pagar 3100, ingreso 7100, gasto 6500 |
| Prefijos de diarios | 11 (bancos/caja/transferencias), `code_digits` 4 |

## Notas

- **Tasa ITBIS:** el módulo usa 10%; si cambia, edita `amount` en
  `data/template/account.tax-cu.csv` y recarga la plantilla (`-u l10n_cu` y/o reload del
  plan contable). En una empresa ya cargada también se puede cambiar desde la UI de impuestos.
- **Numeración:** es una plantilla tipo NIIF PYMES; ajústala al PGCC de tu tipo de empresa
  antes de producción.
- **No mezclar con la vía CSV:** este módulo y los CSVs de `../` (`plan_contable_cuba.csv`,
  `impuestos_cuba.csv`) crean el mismo plan. Elige una vía: el módulo es reutilizable en
  varias bases; los CSV sirven para una base puntual.

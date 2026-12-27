# Plan contable Cuba + ITBIS — importación en Odoo

Archivos de este paquete:

| Archivo | Modelo | Registros |
|---|---|---|
| `plan_contable_cuba.csv` | `account.account` | 35 cuentas |
| `impuestos_cuba.csv` | `account.tax` | 2 impuestos (ITBIS 10% venta y compra) |

## Orden de importación (obligatorio)

1. Primero `plan_contable_cuba.csv`.
2. Después `impuestos_cuba.csv` (sus `ref('cu.3300')`, `ref('cu.7100')` etc. apuntan a los external IDs creados en el paso 1).

## Prerrequisitos

- Odoo 16, 17 o 18 (Community o Enterprise).
- **El plan de cuentas de la base debe estar vacío o sin colisiones de código.** Si la base se creó con el plan genérico de Odoo (cuentas 1000–9999 preexisten), el import fallará con error de `unique constraint` en `code`. Opciones:
  - crear una base nueva sin cargar plan de cuentas, o
  - borrar antes las cuentas existentes (*Contabilidad → Configuración → Plan de cuentas → seleccionar todo → Eliminar*; Odoo bloquea la eliminación si ya tienen movimientos, en cuyo caso se hace en una base nueva).
- Multi-empresa: si tu Odoo tiene más de una empresa, añade la columna `company_id` a cada CSV con el `ref` de la empresa destino. Con una sola empresa no hace falta.

## Importación desde la UI

1. Activa el modo desarrollador: *Ajustes* → baja hasta el final → **Activar el modo desarrollador**.
2. *Contabilidad → Configuración → Plan de cuentas* → ícono de engranaje (o *Favoritos*) → **Importar registros**.
3. Sube `plan_contable_cuba.csv`. Odoo mapea las columnas automáticamente.
4. Pulsa **Test** (valida sin guardar). Si el test pasa, pulsa **Import**.
5. Repite en *Contabilidad → Configuración → Impuestos* con `impuestos_cuba.csv`.

Los campos con `ref('...')` y `[(0,0,{...})]` son sintaxis nativa de importación de Odoo: no los edites.

## Configuración posterior (obligatoria)

Sin esto las facturas no generan asientos completos:

1. **Cuentas por defecto**: *Ajustes → Contabilidad* → "Default Income Account" = 7100, "Default Expense Account" = 9999 (o 6500).
2. **Cuentas de la empresa**: en la ficha de la empresa (o *Contabilidad → Reportes*) asigna:
   - Cuentas por cobrar (Receivable) = 1200
   - Cuentas por pagar (Payable) = 3100
3. **Marcas Default**: en las cuentas 7100, 7200, 9999 y los gastos (6xxx) marca la casilla **Default** para que aparezcan al crear partidas.
4. **Journals**: *Contabilidad → Configuración → Diarios* → crea un diario "Bancos" (cuenta por defecto 1110) y uno "Caja" (1100).
5. **Marcas Ventas/Compras**: en 7100 pon la marca *Sale*; en 5100 la marca *Purchase*, para que las facturas las usen automáticamente.

## Verificación

1. Crea una factura de cliente por 100.00 CUP con ITBIS 10% (Venta).
2. Revisa el asiento generado (*Contabilidad → Diario → buscar la factura*): debe tener
   - 110.00 débeito en 1200 (Cuentas por cobrar)
   - 100.00 crédito en 7100 (Ingresos por ventas)
   - 10.00 crédito en 3300 (Impuestos por pagar)
3. Repite con una factura de proveedor: el 10% debe caer en 1500 (ITBIS recuperable).
4. En *Contabilidad → Informes* genera el Balance de comprobación (con `account_financial_report` de OCA instalado) y verifica que cuadre.

## Notas

- **Tasa ITBIS**: el archivo usa 10%. Si la tasa vigente cambió, ajusta `amount` y las `percentage` de las líneas de repartición (en los dos impuestos).
- **Código de cuentas**: la numeración (1100, 7100…) es una plantilla tipo NIIF PYMES; ajústala a la numeración del PGCC que aplique a tu tipo de empresa (Mipyme, TCP, estatal) antes de importar si la normativa local la exige.
- **Encoding**: los CSVs son UTF-8 sin BOM. No los reguardes con BOM (rompe el mapeo de la primera columna) ni con "ANSI" (rompe los acentos).
- Los external IDs (`cu.1100`, `cu.tax.itbis.10.sale`…) permiten reimportar el mismo CSV para actualizar: si lo importas de nuevo, Odoo actualizará en vez de duplicar.


Orden de importación: primero el plan, después los impuestos (los ref('cu.3300') del segundo CSV apuntan a los external IDs del primero).

┌────────────────────────┬─────────────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│ Archivo                │ Contenido                                                                                                       │
├────────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────────────────────────────┤
│                        │ 35 cuentas: caja/bancos CUP y MLC, por cobrar/pagar, existencias, ITBIS recuperable/por pagar, activos fijos +  │
│ plan_contable_cuba.csv │ amortizaciones, patrimonio, gastos (personal, servicios, alquiler, etc.), ingresos de venta/servicios y la 9999 │
│                        │  de regularización                                                                                              │
├────────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────────────────────────────┤
│ impuestos_cuba.csv     │ ITBIS 10% de venta (líneas de repartición: neto a 7100, impuesto a 3300; refund a 1500) e ITBIS 10% de compra   │
│                        │ deducible (neto a 5100, impuesto a 1500)                                                                        │
├────────────────────────┼─────────────────────────────────────────────────────────────────────────────────────────────────────────────────┤
│ LEEME.md               │ Orden de importación, prerrequisitos, pasos UI, configuración posterior y prueba de verificación                │
└────────────────────────┴─────────────────────────────────────────────────────────────────────────────────────────────────────────────────┘

Tres advertencias clave:

1. Colisión de códigos: si tu base ya tiene el plan genérico de Odoo, el import fallará en unique constraint. Hazlo en una base nueva o borra 
antes las cuentas de ejemplo.
2. Tasa ITBIS: el archivo usa 10% — verifícala contra la normativa vigente antes de importar; si cambió, ajusta amount y las percentage de los 
dos impuestos.
3. Tras importar hay que asignar las cuentas de la empresa (por cobrar 1200, por pagar 3100), las cuentas por defecto de ingresos/gastos y
crear los diarios de Caja y Bancos — está detallado en el LEEME.md con la prueba de verificación (factura de 100 CUP → asiento 110/100/10).

## Instalación automática en Linux (Odoo 18)

Para un servidor Linux nuevo, `setup-odoo18-linux.sh` hace todo de una vez:
instala Odoo 18, descarga los 29 módulos OCA contables, despliega el módulo
`l10n_cu` en formato Odoo 18, aplica la plantilla `cu` (moneda CUP) y verifica.
Ver `INSTALACION_ODOO18_LINUX.md` para uso, requisitos y detalles.

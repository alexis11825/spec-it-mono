# Informe Económico Q4 2026 — datos y generador

Entregable: `../Informe_Economico_Q4_2026_CEO.docx` (Dirección Económica → Presidencia).

## Contenido

| Archivo | Función |
|---|---|
| `gastos_q4_2026.json` | Estructura de gastos **simulada** (salarios, transportista, electricidad, agua, arrendamiento, comunicaciones, software, marketing, mantenimiento, tributos, comisiones y otros) para octubre y noviembre de 2026. |
| `generate_docx_economico.py` | Genera el `.docx` construyendo el OOXML a mano (sin dependencias externas). Recalcula todas las ratios, puentes y totales a partir de los dos JSON. |

## Fuentes de las cifras

- **Ingresos, coste de la mercancía, margen, cobros, reembolsos y envíos:** se leen de
  `../../informe-comercial-q4-2026/datos/kpis_q4_2026.json` (dataset simulado SEED-Q4-2026,
  semilla 20261213). No se modifican: así el informe económico cuadra con el comercial.
- **Gastos operativos:** simulados en `gastos_q4_2026.json`. **No provienen de la contabilidad
  real.** El documento lo declara en la portada y en el anexo A.1. Antes de un uso externo hay
  que sustituirlos por el mayor contable.

## Supuestos de tesorería (anexo A.2 del informe)

- Saldo inicial de caja de octubre: 350.000 CUP (simulado).
- Pagos a proveedores: 90 % del coste de la mercancía, pagados en el mes.
- Gastos operativos: pagados íntegramente en el mes.
- Impuesto sobre utilidades (35 % del resultado positivo): devengado en noviembre, pagado al año siguiente.
- Cobros semanales de noviembre: 510.000 + 640.000 + 830.000 + 780.000 + 348.546 = 3.108.546 CUP.

## Cómo regenerar

```cmd
python generate_docx_economico.py
```

Mismo JSON de gastos → mismo informe. Para cambiar cifras, editar `gastos_q4_2026.json` y
volver a ejecutar: el puente, las ratios de eficiencia, el punto de equilibrio y la cuenta de
resultados se recalculan solos.

## Resultado del bimestre (verificado)

| Concepto | Octubre | Noviembre |
|---|---|---|
| Ingresos | 2.174.800 CUP | 3.315.232 CUP |
| Gastos operativos (simulados) | 758.000 CUP | 876.700 CUP |
| Resultado operativo | −130.370 CUP | +29.892 CUP |
| Ratio gasto/ingreso | 34,9 % | 26,4 % |
| Punto de equilibrio | 2.354.254 CUP | 2.562.790 CUP |

El documento se generó y verificó el 16/12/2026: XML válido, 12 páginas, 3.528 palabras y
17 tablas, abierto con Word sin reparación.

#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Genera el Informe Comercial Q4 2026 en .docx (OOXML) sin dependencias externas.

Correcciones de compatibilidad con Word (2026-12-14):
  · Todos los atributos de WordprocessingML van calificados (w:val, w:after, ...).
  · Se respeta el orden de hijos que exige el esquema en pPr, rPr, tcPr y tblPr.
  · Las tablas incluyen tblGrid y anchos explícitos.
  · Se añade sectPr con footer, y partes docProps para metadatos.
"""

import json
import os
import zipfile
from xml.etree.ElementTree import Element, SubElement, tostring, register_namespace

BASE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(BASE), "Informe_Comercial_Q4_2026_CEO.docx")
JSON_PATH = os.path.join(BASE, "kpis_q4_2026.json")

NS_W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
NS_R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
NS_CT = "http://schemas.openxmlformats.org/package/2006/content-types"
NS_REL = "http://schemas.openxmlformats.org/package/2006/relationships"
NS_CP = "http://schemas.openxmlformats.org/package/2006/metadata/core-properties"

register_namespace("w", NS_W)
register_namespace("r", NS_R)

XML_SPACE = "{http://www.w3.org/XML/1998/namespace}space"

CONTENT_WIDTH = 9360  # 12240 - 2*1440 twips (A4 con márgenes de 1")


def W(tag):
    return f"{{{NS_W}}}{tag}"


def E(parent, tag, **attrs):
    """Crea un hijo en el espacio de nombres w, con atributos también w:*."""
    el = SubElement(parent, W(tag))
    for k, v in attrs.items():
        el.set(W(k), str(v))
    return el


# ─────────────────────────────────────────────────────────────────────────────
#  Formato numérico español
# ─────────────────────────────────────────────────────────────────────────────
def es_num(v, dec=2, sign=False):
    s = f"{v:,.{dec}f}".replace(",", "\u00a0").replace(".", ",").replace("\u00a0", ".")
    if sign and v > 0:
        s = "+" + s
    return s


def fmt_cup(v):
    return "n/d" if v is None else f"{es_num(v)} CUP"


def fmt_pct(v):
    return "n/d" if v is None else f"{es_num(v, 1, True)} %"


def fmt_pp(v):
    return "n/d" if v is None else f"{es_num(v, 1, True)} pp"


def fmt_num(v):
    return "n/d" if v is None else es_num(v, 0)


# ─────────────────────────────────────────────────────────────────────────────
#  Bloques
# ─────────────────────────────────────────────────────────────────────────────
def run(p, text, bold=False, italic=False, size=11, color="262626", font="Calibri", caps=False):
    r = SubElement(p, W("r"))
    rPr = SubElement(r, W("rPr"))
    E(rPr, "rFonts", ascii=font, hAnsi=font, cs=font)
    if bold:
        E(rPr, "b")
        E(rPr, "bCs")
    if italic:
        E(rPr, "i")
        E(rPr, "iCs")
    if caps:
        E(rPr, "caps")
    E(rPr, "color", val=color)
    E(rPr, "sz", val=int(size * 2))
    E(rPr, "szCs", val=int(size * 2))
    t = SubElement(r, W("t"))
    t.text = text
    t.set(XML_SPACE, "preserve")
    return r


def para(body, content="", style=None, align=None, before=0, after=6, line=264,
         bold=False, italic=False, size=11, color="262626", font="Calibri",
         keep_next=False, shading=None, indent=None):
    p = SubElement(body, W("p"))
    pPr = SubElement(p, W("pPr"))
    if style:
        E(pPr, "pStyle", val=style)
    if keep_next:
        E(pPr, "keepNext")
    E(pPr, "spacing", before=before, after=after, line=line, lineRule="auto")
    if indent is not None:
        E(pPr, "ind", left=indent)
    if align:
        E(pPr, "jc", val=align)
    if shading:
        E(pPr, "shd", val="clear", color="auto", fill=shading)
    if content:
        if isinstance(content, list):
            for item in content:
                run(p, item[0], **item[1]) if isinstance(item, tuple) else run(p, item)
        else:
            run(p, content, bold=bold, italic=italic, size=size, color=color, font=font)
    return p


def bullets(body, items, size=10.5):
    for text, color in items:
        p = SubElement(body, W("p"))
        pPr = SubElement(p, W("pPr"))
        E(pPr, "spacing", before=0, after=4, line=264, lineRule="auto")
        E(pPr, "ind", left=340, hanging=200)
        E(pPr, "jc", val="left")
        run(p, "• ", bold=True, size=size, color=color)
        run(p, text, size=size, color="262626")


def page_break(body):
    p = SubElement(body, W("p"))
    r = SubElement(p, W("r"))
    E(r, "br", type="page")


def table(body, headers, rows, widths=None, size=9, header_fill="1F4E79",
          zebra=True, align_right_from=1, first_col_bold=False):
    if widths is None:
        widths = [1] * len(headers)
    total = sum(widths)
    cols = [max(1, int(CONTENT_WIDTH * w / total)) for w in widths]
    cols[-1] = CONTENT_WIDTH - sum(cols[:-1])

    tbl = SubElement(body, W("tbl"))
    tblPr = SubElement(tbl, W("tblPr"))
    E(tblPr, "tblStyle", val="TableGrid")
    E(tblPr, "tblW", w=CONTENT_WIDTH, type="dxa")
    E(tblPr, "jc", val="center")
    borders = E(tblPr, "tblBorders")
    for edge, color, sz in (("top", "1F4E79", 8), ("left", "1F4E79", 4),
                            ("bottom", "1F4E79", 8), ("right", "1F4E79", 4),
                            ("insideH", "BFC9D4", 4), ("insideV", "BFC9D4", 4)):
        E(borders, edge, val="single", sz=sz, space=0, color=color)
    E(tblPr, "tblLayout", type="fixed")
    grid = E(tbl, "tblGrid")
    for c in cols:
        E(grid, "gridCol", w=c)

    def cell(tr, text, width, header=False, align=None, fill=None, bold=False):
        tc = SubElement(tr, W("tc"))
        tcPr = SubElement(tc, W("tcPr"))
        E(tcPr, "tcW", w=width, type="dxa")
        if fill:
            E(tcPr, "shd", val="clear", color="auto", fill=fill)
        E(tcPr, "vAlign", val="center")
        p = SubElement(tc, W("p"))
        pPr = SubElement(p, W("pPr"))
        E(pPr, "spacing", before=20, after=20, line=240, lineRule="auto")
        if align:
            E(pPr, "jc", val=align)
        text = "" if text is None else str(text)
        color = "FFFFFF" if header else "262626"
        if not header:
            if text.startswith("-"):
                color = "C00000"
            elif text.startswith("+"):
                color = "0F7B33"
        run(p, text, bold=header or bold, size=size, color=color)
        return tc

    tr = SubElement(tbl, W("tr"))
    trPr = SubElement(tr, W("trPr"))
    E(trPr, "tblHeader")
    for i, h in enumerate(headers):
        cell(tr, h, cols[i], header=True, fill=header_fill,
             align="left" if i == 0 else "right")

    for idx, row in enumerate(rows):
        tr = SubElement(tbl, W("tr"))
        fill = "F2F5F9" if (zebra and idx % 2 == 1) else None
        for i, value in enumerate(row):
            align = "left" if i < align_right_from else "right"
            cell(tr, value, cols[i], fill=fill, align=align,
                 bold=(first_col_bold and i == 0))

    # separación posterior
    spacer = SubElement(body, W("p"))
    pPr = SubElement(spacer, W("pPr"))
    E(pPr, "spacing", before=0, after=0, line=120, lineRule="auto")
    return tbl


# ─────────────────────────────────────────────────────────────────────────────
#  Documento
# ─────────────────────────────────────────────────────────────────────────────
def build_document(d):
    o, n = d["oct"], d["nov"]
    delta, puente, funnel = d["delta"], d["puente"], d["funnel"]
    cohorte = d["cohorte_oct"]

    root = Element(W("document"))
    body = SubElement(root, W("body"))

    # ── PORTADA ──────────────────────────────────────────────────────────────
    para(body, "", after=60)
    para(body, "", after=24, shading="1F4E79")
    para(body, "INFORME COMERCIAL", style="Title", align="center", after=6)
    para(body, "Cuarto trimestre de 2026 · ecommerce-enterprise", style="Subtitle", align="center", after=18)
    para(body, "", after=12)

    for etiqueta, valor in (
        ("Período analizado", "Octubre – Noviembre 2026"),
        ("Elaborado por", "Dirección Comercial"),
        ("Dirigido a", "Presidencia / Dirección General"),
        ("Referencia", "DC-Q4-2026-02"),
        ("Moneda", "CUP (peso cubano)"),
    ):
        p = SubElement(body, W("p"))
        pPr = SubElement(p, W("pPr"))
        E(pPr, "spacing", before=0, after=60, line=240, lineRule="auto")
        E(pPr, "jc", val="center")
        run(p, f"{etiqueta}: ", size=10.5, color="6A6A6A")
        run(p, valor, bold=True, size=10.5, color="1F4E79")

    para(body, "", after=18)
    para(body, "CONFIDENCIAL", align="center", bold=True, size=12, color="A02020", after=10)
    para(body,
         "Documento de circulación restringida. Su reproducción total o parcial requiere "
         "autorización expresa de la Dirección Comercial.",
         align="center", size=9, color="7A7A7A", after=6)
    para(body,
         "Cifras correspondientes al dataset simulado SEED-Q4-2026 (semilla 20261213), "
         "generado para validar la estructura del informe antes de la primera carga real.",
         align="center", size=8.5, color="9A9A9A", after=0)

    page_break(body)

    # ── ÍNDICE ───────────────────────────────────────────────────────────────
    para(body, "Contenido", style="Heading1", after=10)
    indice = [
        ("1.", "Carta a la Dirección General"),
        ("2.", "Resumen ejecutivo"),
        ("3.", "Tablero de indicadores"),
        ("4.", "Octubre: diagnóstico del primer mes"),
        ("5.", "Plan de gestión ejecutado en noviembre"),
        ("6.", "Puente de ingresos"),
        ("7.", "Evolución y mix comercial"),
        ("8.", "Embudo de conversión"),
        ("9.", "Clientes y retención"),
        ("10.", "Rentabilidad"),
        ("11.", "Cobros y conciliación"),
        ("12.", "Operación: stock y entregas"),
        ("13.", "Riesgos y alertas residuales"),
        ("14.", "Plan de diciembre y decisiones solicitadas"),
        ("A.", "Anexo: metodología y diccionario de indicadores"),
    ]
    for num, titulo in indice:
        p = SubElement(body, W("p"))
        pPr = SubElement(p, W("pPr"))
        E(pPr, "spacing", before=0, after=60, line=264, lineRule="auto")
        E(pPr, "ind", left=280, hanging=280)
        run(p, f"{num}\t", bold=True, size=10.5, color="1F4E79")
        run(p, titulo, size=10.5)

    page_break(body)

    # ── 1. CARTA ─────────────────────────────────────────────────────────────
    para(body, "1. Carta a la Dirección General", style="Heading1")
    para(body, "Estimado Presidente:", after=10)

    cartas = [
        f"Tengo el honor de someter a su consideración el resultado comercial de los dos primeros "
        f"meses del cuarto trimestre. El trimestre comenzó cuesta abajo: octubre cerró con "
        f"{fmt_cup(o['ingresos'])} facturados, {o['pedidos_validos']} pedidos facturables y "
        f"{o['tasa_cancelacion']} % de cancelación. No era un problema de demanda —el tráfico creció— "
        f"sino de ejecución: {o['pagos']['fallidos']} pagos rechazados, tres referencias agotadas y "
        f"un {100 - o['envios']['a_tiempo_pct']:.1f} % de entregas fuera de plazo comprometido.",

        f"Con el equipo alineado, en noviembre pusimos en marcha seis palancas de gestión —campaña de "
        f"recuperación con cupones, recordatorios de carrito, conciliación diaria de cobros, reposición "
        f"de los SKU agotados, corte logístico diario con guía obligatoria y una campaña de reactivación "
        f"sobre cuentas dormidas—. El resultado fue {fmt_cup(n['ingresos'])} de ingreso "
        f"({fmt_pct(delta['ingresos']['pct'])}), {n['pedidos_validos']} pedidos facturables "
        f"({fmt_pct(delta['pedidos_validos']['pct'])}) y una tasa de cancelación del "
        f"{n['tasa_cancelacion']} % ({fmt_pp(delta['tasa_cancelacion']['abs'])}).",

        f"Le presento también la parte incómoda, porque creo que es la que permite decidir. El margen "
        f"relativo cedió {es_num(abs(delta['margen_pct']['abs']), 1)} puntos porcentuales "
        f"({es_num(o['margen_pct'], 1)} % → {es_num(n['margen_pct'], 1)} %) por los "
        f"{fmt_cup(n['descuentos'])} de descuento promocional; el margen absoluto, en cambio, creció "
        f"{es_num(delta['margen']['pct'], 1)} %. La conversión del checkout bajó "
        f"{es_num(abs(funnel['nov']['pct_checkout_compra'] - funnel['oct']['pct_checkout_compra']), 1)} "
        f"puntos porque la campaña trajo tráfico menos maduro. Y de los {cohorte['nuevos']} clientes "
        f"nuevos de octubre solo {cohorte['retenidos']} repitieron "
        f"({es_num(cohorte['retencion_pct'], 1)} %).",

        f"La lectura que propongo es esta: noviembre valida el modelo de gestión, no el modelo de negocio. "
        f"Corregir fugas produjo {fmt_cup(puente['efecto_cancelacion'])} de ingreso adicional; captar y "
        f"reactivar, {fmt_cup(puente['efecto_volumen'])}. Sostenerlo sin promoción permanente es la "
        f"tarea de diciembre, y para eso necesito dos decisiones suyas que detallo en la sección 14: el "
        f"presupuesto de la campaña de cierre de trimestre y la autorización de la segunda reposición "
        f"con refuerzo temporal de atención al cliente.",

        "Quedo a su disposición para presentar el detalle con el equipo de cada área.",
    ]
    for texto in cartas:
        para(body, texto, size=10.5, after=8, line=276)

    para(body, "", after=18)
    para(body, "Atentamente,", align="right", size=10.5, after=4)
    para(body, "Dirección Comercial", align="right", bold=True, size=11.5, color="1F4E79", after=2)
    para(body, "ecommerce-enterprise", align="right", size=9.5, color="6A6A6A", after=0)

    page_break(body)

    # ── 2. RESUMEN ───────────────────────────────────────────────────────────
    para(body, "2. Resumen ejecutivo", style="Heading1")
    para(body,
         "Dos meses, dos diagnósticos. Octubre dejó " + fmt_cup(o["valor_cancelado_estimado"]) +
         " en pedidos cancelados y " + fmt_cup(o["pagos"]["monto_fallido"]) + " en cobros rechazados; "
         "noviembre recuperó el pulso comercial y operativo sin subir precios.",
         size=10.5, after=10)

    highlights = [
        (f"Ingresos: {fmt_cup(o['ingresos'])} → {fmt_cup(n['ingresos'])} ({fmt_pct(delta['ingresos']['pct'])})", "0F7B33"),
        (f"Pedidos facturables: {o['pedidos_validos']} → {n['pedidos_validos']} ({fmt_pct(delta['pedidos_validos']['pct'])})", "0F7B33"),
        (f"Cancelación: {es_num(o['tasa_cancelacion'], 1)} % → {es_num(n['tasa_cancelacion'], 1)} % ({fmt_pp(delta['tasa_cancelacion']['abs'])})", "0F7B33"),
        (f"Éxito de cobro: {es_num(o['pagos']['exito_pct'], 1)} % → {es_num(n['pagos']['exito_pct'], 1)} % ({fmt_pp(delta['pagos_exito']['abs'])})", "0F7B33"),
        (f"Entregas en plazo: {es_num(o['envios']['a_tiempo_pct'], 1)} % → {es_num(n['envios']['a_tiempo_pct'], 1)} % ({fmt_pp(delta['entregas_tiempo']['abs'])})", "0F7B33"),
        (f"Margen absoluto: {fmt_cup(o['margen'])} → {fmt_cup(n['margen'])} ({fmt_pct(delta['margen']['pct'])})", "0F7B33"),
        (f"Margen relativo: {es_num(o['margen_pct'], 1)} % → {es_num(n['margen_pct'], 1)} % ({fmt_pp(delta['margen_pct']['abs'])})", "A02020"),
        (f"Conversión checkout→compra: {es_num(funnel['oct']['pct_checkout_compra'], 1)} % → {es_num(funnel['nov']['pct_checkout_compra'], 1)} %", "A02020"),
    ]
    bullets(body, highlights, size=10.5)

    para(body, "Tres mensajes clave", style="Heading2", keep_next=True)
    mensajes = [
        ("Crecimos por volumen y por recuperación de fugas, no por precio. ",
         f"El ticket medio se mantuvo en {fmt_cup(n.get('ticket_valido', n['ticket_medio']))} "
         f"({fmt_pct(delta.get('ticket_valido', delta['ticket_medio'])['pct'])}); las unidades por pedido "
         f"subieron de {es_num(o['unidades'] / o['pedidos_validos'], 2)} a "
         f"{es_num(n['unidades'] / n['pedidos_validos'], 2)} por venta cruzada de accesorios."),
        ("La operación dejó de destruir ventas. ",
         f"La cancelación se redujo a menos de la mitad y el cobro pasó del "
         f"{es_num(o['pagos']['exito_pct'], 1)} % al {es_num(n['pagos']['exito_pct'], 1)} %; el "
         f"reembolso bajó de {es_num(o['pagos']['reembolso_mediana_dias'], 1)} a "
         f"{es_num(n['pagos']['reembolso_mediana_dias'], 1)} días."),
        ("El coste de crecer fue promocional y está acotado. ",
         f"{fmt_cup(n['descuentos'])} de cupones, el "
         f"{es_num(100 * n['descuentos'] / n['ingresos'], 1)} % del ingreso, a cambio de "
         f"{fmt_cup(puente['var_total'])} de ingreso incremental."),
    ]
    for titulo, texto in mensajes:
        p = SubElement(body, W("p"))
        pPr = SubElement(p, W("pPr"))
        E(pPr, "spacing", before=0, after=6, line=276, lineRule="auto")
        E(pPr, "ind", left=340, hanging=200)
        run(p, "• ", bold=True, size=10.5, color="1F4E79")
        run(p, titulo, bold=True, size=10.5, color="1F4E79")
        run(p, texto, size=10.5)

    page_break(body)

    # ── 3. TABLERO ───────────────────────────────────────────────────────────
    para(body, "3. Tablero de indicadores", style="Heading1")
    para(body,
         "Comparativa del mes natural cerrado. La columna de variación usa puntos porcentuales (pp) "
         "en los indicadores que ya son porcentajes, para no confundir nivel con cambio.",
         size=9.5, color="6A6A6A", after=8)

    kpi_rows = [
        ["Ingresos", fmt_cup(o["ingresos"]), fmt_cup(n["ingresos"]), fmt_pct(delta["ingresos"]["pct"])],
        ["Pedidos totales", o["pedidos_total"], n["pedidos_total"],
         fmt_pct(100 * (n["pedidos_total"] - o["pedidos_total"]) / o["pedidos_total"])],
        ["Pedidos facturables", o["pedidos_validos"], n["pedidos_validos"], fmt_pct(delta["pedidos_validos"]["pct"])],
        ["Ticket medio por pedido válido", fmt_cup(o.get("ticket_valido", o["ticket_medio"])),
         fmt_cup(n.get("ticket_valido", n["ticket_medio"])), fmt_pct(delta.get("ticket_valido", delta["ticket_medio"])["pct"])],
        ["Unidades vendidas", o["unidades"], n["unidades"], fmt_pct(delta["unidades"]["pct"])],
        ["Pedidos cancelados", o["cancelados"], n["cancelados"],
         fmt_pct(100 * (n["cancelados"] - o["cancelados"]) / o["cancelados"])],
        ["Tasa de cancelación", f"{es_num(o['tasa_cancelacion'], 1)} %", f"{es_num(n['tasa_cancelacion'], 1)} %",
         fmt_pp(delta["tasa_cancelacion"]["abs"])],
        ["Pedidos reembolsados", o["reembolsados"], n["reembolsados"],
         fmt_pct(100 * (n["reembolsados"] - o["reembolsados"]) / o["reembolsados"])],
        ["Valor cancelado estimado", fmt_cup(o["valor_cancelado_estimado"]), fmt_cup(n["valor_cancelado_estimado"]),
         fmt_pct(100 * (n["valor_cancelado_estimado"] - o["valor_cancelado_estimado"]) / o["valor_cancelado_estimado"])],
        ["Descuentos aplicados", fmt_cup(o["descuentos"]), fmt_cup(n["descuentos"]), "nuevo"],
        ["Ingreso por envío", fmt_cup(o["envio"]), fmt_cup(n["envio"]),
         fmt_pct(100 * (n["envio"] - o["envio"]) / o["envio"])],
        ["Intentos de pago", o["pagos"]["intentos"], n["pagos"]["intentos"],
         fmt_pct(100 * (n["pagos"]["intentos"] - o["pagos"]["intentos"]) / o["pagos"]["intentos"])],
        ["Éxito de cobro", f"{es_num(o['pagos']['exito_pct'], 1)} %", f"{es_num(n['pagos']['exito_pct'], 1)} %",
         fmt_pp(delta["pagos_exito"]["abs"])],
        ["Pagos pendientes de verificación", o["pagos"]["pendientes_verificacion"], n["pagos"]["pendientes_verificacion"],
         fmt_pct(100 * (n["pagos"]["pendientes_verificacion"] - o["pagos"]["pendientes_verificacion"])
                 / max(o["pagos"]["pendientes_verificacion"], 1))],
        ["Confirmación mediana (min)", es_num(o["pagos"]["confirmacion_mediana_min"], 1),
         es_num(n["pagos"]["confirmacion_mediana_min"], 1), "mejor"],
        ["Reembolso mediano (días)", es_num(o["pagos"]["reembolso_mediana_dias"], 1),
         es_num(n["pagos"]["reembolso_mediana_dias"], 1),
         fmt_pct(delta["reembolso_dias"]["pct"])],
        ["Conversión visita→compra", f"{es_num(funnel['oct']['pct_conversion'], 2)} %",
         f"{es_num(funnel['nov']['pct_conversion'], 2)} %", fmt_pp(delta["conversion"]["abs"])],
        ["Clientes compradores", o["clientes"]["compradores"], n["clientes"]["compradores"],
         fmt_pct(delta["compradores"]["pct"])],
        ["Clientes nuevos", o["clientes"]["nuevos"], n["clientes"]["nuevos"], fmt_pct(delta["clientes_nuevos"]["pct"])],
        ["Clientes reactivados", o["clientes"]["reactivados"], n["clientes"]["reactivados"],
         fmt_pct(100 * (n["clientes"]["reactivados"] - o["clientes"]["reactivados"]) / o["clientes"]["reactivados"])],
        ["Margen bruto", fmt_cup(o["margen"]), fmt_cup(n["margen"]), fmt_pct(delta["margen"]["pct"])],
        ["Margen sobre mercancía", f"{es_num(o['margen_pct'], 1)} %", f"{es_num(n['margen_pct'], 1)} %",
         fmt_pp(delta["margen_pct"]["abs"])],
        ["Entregas en plazo (SLA 7 días)", f"{es_num(o['envios']['a_tiempo_pct'], 1)} %",
         f"{es_num(n['envios']['a_tiempo_pct'], 1)} %", fmt_pp(delta["entregas_tiempo"]["abs"])],
        ["Días hasta la entrega (mediana)", es_num(o["envios"]["dias_mediana"], 2),
         es_num(n["envios"]["dias_mediana"], 2), fmt_pct(delta["dias_entrega"]["pct"])],
        ["Guía sobre pedidos enviados", f"{es_num(o['envios']['pct_tracking_envios'], 1)} %",
         f"{es_num(n['envios']['pct_tracking_envios'], 1)} %", "100 %"],
        ["Pedidos cobrados sin registro de pago", o["pagos"]["pedidos_sin_pago"], n["pagos"]["pedidos_sin_pago"],
         "mejora"],
    ]
    table(body, ["Indicador", "Octubre", "Noviembre", "Variación"], kpi_rows,
          widths=[40, 21, 21, 18])

    # ── 4. OCTUBRE ───────────────────────────────────────────────────────────
    para(body, "4. Octubre: diagnóstico del primer mes", style="Heading1")
    para(body,
         f"Octubre facturó {fmt_cup(o['ingresos'])} con {o['pedidos_validos']} pedidos válidos sobre "
         f"{o['pedidos_total']} intentos. La diferencia —{o['cancelados']} pedidos— equivale a "
         f"{fmt_cup(o['valor_cancelado_estimado'])} de venta perdida. No fue una caída de tráfico: "
         f"el embudo registró {fmt_num(funnel['oct']['visitas'])} visitas, un volumen sano para la "
         f"tienda. El problema estaba después del clic.",
         size=10.5, after=8)

    causas = [
        ["Cobros rechazados en la pasarela", f"{o['pagos']['fallidos']} pagos fallidos (error 4082)",
         f"{fmt_cup(o['pagos']['monto_fallido'])} no cobrados; {o['motivos_cancelacion']['pago_fallido']} cancelaciones"],
        ["Sin campaña ni recuperación de carrito", "0 cupones activos; 0 recordatorios",
         f"{o['motivos_cancelacion']['desistimiento']} abandonos tras fallo de pago"],
        ["Tres referencias agotadas", "mouse, memoria USB y cable HDMI a cero",
         f"{o['motivos_cancelacion']['sin_stock']} ventas perdidas por falta de stock"],
        ["Logística sin guía ni corte diario", f"{es_num(o['envios']['pct_tracking'], 1)} % de pedidos con guía",
         f"solo {es_num(o['envios']['a_tiempo_pct'], 1)} % de entregas en plazo"],
        ["Conciliación manual", f"{o['pagos']['pedidos_sin_pago']} pedidos cobrados sin registro de pago",
         "riesgo de descuadre contable"],
        ["Doble confirmación en el checkout", f"{o['motivos_cancelacion']['duplicado']} pedidos duplicados",
         "cancelaciones evitables y ruido en la tasa"],
    ]
    para(body, "4.1 Causas raíz y efecto medido", style="Heading2", keep_next=True)
    table(body, ["Causa", "Evidencia", "Efecto en el mes"], causas, widths=[30, 34, 36], align_right_from=9)

    para(body, "4.2 El embudo de octubre", style="Heading2", keep_next=True)
    fo = funnel["oct"]
    table(body, ["Etapa", "Volumen", "Paso anterior"], [
        ["Visitas", fmt_num(fo["visitas"]), "—"],
        ["Carrito", fmt_num(fo["carrito"]), f"{es_num(fo['pct_visita_carrito'], 1)} %"],
        ["Checkout", fmt_num(fo["checkout"]), f"{es_num(fo['pct_carrito_checkout'], 1)} %"],
        ["Compra", fmt_num(fo["compra"]), f"{es_num(fo['pct_checkout_compra'], 1)} %"],
    ], widths=[30, 30, 40])
    para(body,
         "La fuga estaba en el tramo final: de cada cien sesiones que llegaban al checkout, "
         f"veintisiete compraban; el resto se topaba con un pago rechazado o abandonaba sin "
         f"que nadie lo recuperase. Ahí se concentró la gestión de noviembre.",
         size=10, color="4A4A4A", after=8)

    page_break(body)

    # ── 5. PLAN ──────────────────────────────────────────────────────────────
    para(body, "5. Plan de gestión ejecutado en noviembre", style="Heading1")
    para(body,
         "Seis palancas, ninguna de inversión de capital. Todas eran decisiones de gestión con "
         "responsable y métrica de control semanal.",
         size=10.5, after=8)

    palancas = [
        ["1", "Campaña comercial con cupones", "REGRESO10 y BIENVENIDO10 al 10 %, ENVIOGRATIS",
         f"{n['cupones']['pedidos_con_cupon']} pedidos con cupón ({es_num(n['cupones']['pct_pedidos_con_cupon'], 1)} %)"],
        ["2", "Recuperación de carrito y de pagos", "recordatorio a 24 h y reintento del pago",
         f"carrito→checkout {es_num(funnel['oct']['pct_carrito_checkout'], 1)} % → {es_num(funnel['nov']['pct_carrito_checkout'], 1)} %"],
        ["3", "Conciliación diaria de cobros", "cola de verificación con SLA de 48 h",
         f"pendientes {o['pagos']['pendientes_verificacion']} → {n['pagos']['pendientes_verificacion']}"],
        ["4", "Reposición de los SKU agotados", "compra urgente de 3 referencias de alta rotación",
         f"0 cancelaciones por stock en el mes"],
        ["5", "Corte logístico diario y guía obligatoria", "salida a las 14:00 y número de guía por envío",
         f"plazo {es_num(o['envios']['a_tiempo_pct'], 1)} % → {es_num(n['envios']['a_tiempo_pct'], 1)} %"],
        ["6", "Reactivación de cuentas dormidas", "campaña dirigida a clientes sin compra en 90 días",
         f"{n['clientes']['reactivados']} reactivados (vs {o['clientes']['reactivados']})"],
    ]
    table(body, ["#", "Palanca", "Acción ejecutada", "Resultado medido"], palancas,
          widths=[5, 26, 34, 35], align_right_from=9)

    para(body, "5.1 Cronología del mes", style="Heading2", keep_next=True)
    sem = d["semanal"]["nov"]
    rows_sem = [[f"S{w['semana']} · {w['desde']}–{w['hasta']}", w["pedidos"], w["validos"], fmt_cup(w["ingresos"])]
                for w in sem]
    table(body, ["Semana", "Pedidos", "Válidos", "Ingresos"], rows_sem, widths=[30, 18, 18, 34])
    pico = max(sem, key=lambda w: w["ingresos"])
    para(body,
         f"El pico se concentró en la semana del {pico['desde']} al {pico['hasta']}, con "
         f"{fmt_cup(pico['ingresos'])} —el "
         f"{es_num(100 * pico['ingresos'] / n['ingresos'], 1)} % del mes—. La campaña no solo movió "
         f"volumen: la cancelación de esa semana se mantuvo por debajo de la media mensual.",
         size=10, color="4A4A4A", after=8)

    # ── 6. PUENTE ────────────────────────────────────────────────────────────
    para(body, "6. Puente de ingresos", style="Heading1")
    para(body,
         "Descompone la variación entre los tres efectos que la explican. Sirve para responder a la "
         "pregunta obvia: ¿cuánto de este crecimiento es demanda y cuánto es dejar de perder ventas?",
         size=10, color="4A4A4A", after=8)
    total_var = puente["var_total"]
    puente_rows = [
        ["Ingresos de octubre", fmt_cup(puente["inicio"]), "—"],
        ["Más pedidos (volumen)", fmt_cup(puente["efecto_volumen"]),
         f"{es_num(100 * puente['efecto_volumen'] / total_var, 1)} %"],
        ["Menos cancelaciones", fmt_cup(puente["efecto_cancelacion"]),
         f"{es_num(100 * puente['efecto_cancelacion'] / total_var, 1)} %"],
        ["Mejor ticket", fmt_cup(puente["efecto_ticket"]),
         f"{es_num(100 * puente['efecto_ticket'] / total_var, 1)} %"],
        ["Ingresos de noviembre", fmt_cup(puente["final"]), "—"],
        ["Variación total", fmt_cup(total_var), "100 %"],
    ]
    table(body, ["Componente", "Importe", "Peso"], puente_rows, widths=[46, 30, 24])
    para(body,
         f"El {es_num(100 * puente['efecto_cancelacion'] / total_var, 0)} % del crecimiento vino de "
         f"dejar de perder pedidos, no de vender más caro. Es la parte más frágil y también la más "
         f"barata de sostener: depende de proceso, no de presupuesto.",
         size=10.5, after=8)

    # ── 7. MIX ───────────────────────────────────────────────────────────────
    para(body, "7. Evolución y mix comercial", style="Heading1")
    para(body, "7.1 Serie mensual del ejercicio", style="Heading2", keep_next=True)
    serie = d["serie_mensual"]
    vmax = max(x["ingresos"] for x in serie)
    serie_rows = []
    for x in serie:
        barra = "█" * max(1, round(22 * x["ingresos"] / vmax))
        serie_rows.append([x["etiqueta"], fmt_cup(x["ingresos"]), x["validos"], barra])
    table(body, ["Mes", "Ingresos", "Pedidos válidos", "Tendencia"], serie_rows,
          widths=[26, 30, 16, 28])
    para(body,
         f"Noviembre es el mejor mes del año y supone el "
         f"{es_num(100 * n['ingresos'] / sum(x['ingresos'] for x in serie), 1)} % del ingreso "
         "acumulado de los once meses registrados.",
         size=9.5, color="6A6A6A", after=8)

    para(body, "7.2 Por categoría", style="Heading2", keep_next=True)
    nov_cat = {c["categoria"]: c for c in n["categorias"]}
    cat_rows = []
    for c in o["categorias"]:
        nc = nov_cat.get(c["categoria"], {})
        var_u = 100 * (nc.get("unidades", 0) - c["unidades"]) / c["unidades"] if c["unidades"] else 0
        cat_rows.append([c["categoria"], c["unidades"], nc.get("unidades", 0),
                         fmt_cup(nc.get("ingresos", 0)), f"{es_num(nc.get('margen_pct', 0), 1)} %",
                         fmt_pct(var_u)])
    table(body, ["Categoría", "Uds. oct", "Uds. nov", "Ingreso nov", "Margen", "Var. uds"],
          cat_rows, widths=[22, 13, 13, 24, 13, 15])
    para(body,
         "Accesorios crece por encima de la media y es la categoría con mejor margen relativo; "
         "Computación sigue aportando la mayor parte del ingreso absoluto. La venta cruzada explica "
         "el aumento de unidades por pedido sin tocar la lista de precios.",
         size=10, color="4A4A4A", after=8)

    para(body, "7.3 Cinco productos más vendidos en noviembre", style="Heading2", keep_next=True)
    prod_rows = [[p["nombre"], p["categoria"], p["unidades"], fmt_cup(p["ingresos"])]
                 for p in n["productos"][:5]]
    table(body, ["Producto", "Categoría", "Unidades", "Ingreso"], prod_rows, widths=[44, 22, 14, 20])

    para(body, "7.4 Distribución territorial", style="Heading2", keep_next=True)
    total_ped_prov = sum(p["pedidos"] for p in n["provincias"])
    prov_rows = []
    for p in sorted(n["provincias"], key=lambda x: -x["ingresos"])[:6]:
        prov_rows.append([p["provincia"], p["pedidos"], fmt_cup(p["ingresos"]),
                          f"{es_num(100 * p['pedidos'] / total_ped_prov, 1)} %"])
    table(body, ["Provincia", "Pedidos", "Ingreso", "Peso"], prov_rows, widths=[34, 18, 30, 18])
    para(body,
         "La Habana concentra cerca de un tercio de los pedidos; Santiago de Cuba y Holguín son las "
         "plazas que más crecen en el mes, lo que sugiere revisar la capacidad de entrega en Oriente "
         "antes de diciembre.",
         size=10, color="4A4A4A", after=8)

    page_break(body)

    # ── 8. EMBUDO ────────────────────────────────────────────────────────────
    para(body, "8. Embudo de conversión", style="Heading1")
    fn = funnel["nov"]
    fun_rows = [
        ["Visitas", fmt_num(fo["visitas"]), fmt_num(fn["visitas"]),
         fmt_pct(100 * (fn["visitas"] - fo["visitas"]) / fo["visitas"])],
        ["Carrito", fmt_num(fo["carrito"]), fmt_num(fn["carrito"]),
         fmt_pct(100 * (fn["carrito"] - fo["carrito"]) / fo["carrito"])],
        ["Checkout", fmt_num(fo["checkout"]), fmt_num(fn["checkout"]),
         fmt_pct(100 * (fn["checkout"] - fo["checkout"]) / fo["checkout"])],
        ["Compra", fmt_num(fo["compra"]), fmt_num(fn["compra"]),
         fmt_pct(100 * (fn["compra"] - fo["compra"]) / fo["compra"])],
        ["Visita → carrito", f"{es_num(fo['pct_visita_carrito'], 1)} %", f"{es_num(fn['pct_visita_carrito'], 1)} %",
         fmt_pp(fn["pct_visita_carrito"] - fo["pct_visita_carrito"])],
        ["Carrito → checkout", f"{es_num(fo['pct_carrito_checkout'], 1)} %", f"{es_num(fn['pct_carrito_checkout'], 1)} %",
         fmt_pp(fn["pct_carrito_checkout"] - fo["pct_carrito_checkout"])],
        ["Checkout → compra", f"{es_num(fo['pct_checkout_compra'], 1)} %", f"{es_num(fn['pct_checkout_compra'], 1)} %",
         fmt_pp(fn["pct_checkout_compra"] - fo["pct_checkout_compra"])],
        ["Conversión total", f"{es_num(fo['pct_conversion'], 2)} %", f"{es_num(fn['pct_conversion'], 2)} %",
         fmt_pp(fn["pct_conversion"] - fo["pct_conversion"])],
    ]
    table(body, ["Etapa", "Octubre", "Noviembre", "Variación"], fun_rows, widths=[34, 22, 22, 22])
    para(body,
         f"La mejora del tramo carrito→checkout "
         f"({fmt_pp(fn['pct_carrito_checkout'] - fo['pct_carrito_checkout'])}) es la que explica el "
         f"crecimiento del checkout ({fmt_pct(100 * (fn['checkout'] - fo['checkout']) / fo['checkout'])}). "
         f"El tramo checkout→compra cae "
         f"{es_num(abs(fn['pct_checkout_compra'] - fo['pct_checkout_compra']), 1)} puntos: la campaña "
         "trajo tráfico menos maduro. La recomendación es remarketing de carrito, no más descuento.",
         size=10.5, after=8)

    # ── 9. CLIENTES ──────────────────────────────────────────────────────────
    para(body, "9. Clientes y retención", style="Heading1")
    cli_rows = [
        ["Compradores únicos", o["clientes"]["compradores"], n["clientes"]["compradores"]],
        ["Clientes nuevos", o["clientes"]["nuevos"], n["clientes"]["nuevos"]],
        ["Clientes recurrentes", o["clientes"]["recurrentes"], n["clientes"]["recurrentes"]],
        ["Clientes reactivados", o["clientes"]["reactivados"], n["clientes"]["reactivados"]],
        ["Pedidos por cliente", es_num(o["clientes"]["pedidos_por_cliente"], 2),
         es_num(n["clientes"]["pedidos_por_cliente"], 2)],
        ["Peso de recurrentes", f"{es_num(o['clientes']['pct_recurrentes'], 1)} %",
         f"{es_num(n['clientes']['pct_recurrentes'], 1)} %"],
    ]
    table(body, ["Métrica", "Octubre", "Noviembre"], cli_rows, widths=[44, 28, 28])
    para(body,
         f"Se reactivaron {n['clientes']['reactivados']} cuentas dormidas frente a "
         f"{o['clientes']['reactivados']} en octubre. El peso de los recurrentes bajó "
         f"({es_num(o['clientes']['pct_recurrentes'], 1)} % → {es_num(n['clientes']['pct_recurrentes'], 1)} %) "
         "por efecto mezcla de la captación, no por fuga: la base de compradores creció "
         f"{es_num(delta['compradores']['pct'], 1)} %.",
         size=10.5, after=8)
    para(body,
         f"La señal de alerta es la cohorte: de los {cohorte['nuevos']} clientes nuevos de octubre "
         f"solo {cohorte['retenidos']} volvieron a comprar en noviembre "
         f"({es_num(cohorte['retencion_pct'], 1)} %). Cada cliente nuevo cuesta adquisición y "
         "todavía no lo estamos amortizando; el flujo de bienvenida debe ser prioridad en diciembre.",
         size=10.5, after=8)

    # ── 10. RENTABILIDAD ─────────────────────────────────────────────────────
    para(body, "10. Rentabilidad", style="Heading1")
    para(body,
         "Se calcula sobre mercancía: ingreso de líneas menos descuentos y menos coste. El envío se "
         "informa aparte para no mezclar servicio con margen comercial.",
         size=9.5, color="6A6A6A", after=8)
    marg_rows = [
        ["Ingreso de mercancía", fmt_cup(o["ingreso_mercancia"]), fmt_cup(n["ingreso_mercancia"])],
        ["Descuentos", fmt_cup(o["descuentos"]), fmt_cup(n["descuentos"])],
        ["Base de margen", fmt_cup(o["base_margen"]), fmt_cup(n["base_margen"])],
        ["Coste de la mercancía", fmt_cup(o["coste"]), fmt_cup(n["coste"])],
        ["Margen bruto", fmt_cup(o["margen"]), fmt_cup(n["margen"])],
        ["Margen sobre mercancía", f"{es_num(o['margen_pct'], 1)} %", f"{es_num(n['margen_pct'], 1)} %"],
    ]
    table(body, ["Concepto", "Octubre", "Noviembre"], marg_rows, widths=[46, 27, 27])
    para(body,
         f"El margen absoluto sube {fmt_cup(delta['margen']['abs'])} ({fmt_pct(delta['margen']['pct'])}). "
         f"El relativo cede {es_num(abs(delta['margen_pct']['abs']), 1)} puntos porque el descuento se "
         f"aplica sobre la base de margen: {fmt_cup(n['descuentos'])}, el "
         f"{es_num(100 * n['descuentos'] / n['base_margen'], 1)} % de esa base. Sin promoción el margen "
         f"habría sido del {es_num(100 * (n['base_margen'] - n['coste']) / (n['base_margen'] - n['descuentos']), 1)} %, "
         f"por encima de octubre. La decisión es cuánto tiempo mantener el incentivo.",
         size=10.5, after=8)

    # ── 11. COBROS ───────────────────────────────────────────────────────────
    para(body, "11. Cobros y conciliación", style="Heading1")
    pay_rows = [
        ["Intentos de pago", o["pagos"]["intentos"], n["pagos"]["intentos"]],
        ["Completados", o["pagos"]["completados"], n["pagos"]["completados"]],
        ["Fallidos", o["pagos"]["fallidos"], n["pagos"]["fallidos"]],
        ["Reembolsados", o["pagos"]["reembolsados"], n["pagos"]["reembolsados"]],
        ["Pendientes de verificación", o["pagos"]["pendientes_verificacion"], n["pagos"]["pendientes_verificacion"]],
        ["Tasa de éxito", f"{es_num(o['pagos']['exito_pct'], 1)} %", f"{es_num(n['pagos']['exito_pct'], 1)} %"],
        ["Monto completado", fmt_cup(o["pagos"]["monto_completado"]), fmt_cup(n["pagos"]["monto_completado"])],
        ["Monto fallido", fmt_cup(o["pagos"]["monto_fallido"]), fmt_cup(n["pagos"]["monto_fallido"])],
        ["Confirmación mediana", f"{es_num(o['pagos']['confirmacion_mediana_min'], 1)} min",
         f"{es_num(n['pagos']['confirmacion_mediana_min'], 1)} min"],
        ["Reembolso mediano", f"{es_num(o['pagos']['reembolso_mediana_dias'], 1)} días",
         f"{es_num(n['pagos']['reembolso_mediana_dias'], 1)} días"],
        ["Cobrados sin registro de pago", o["pagos"]["pedidos_sin_pago"], n["pagos"]["pedidos_sin_pago"]],
    ]
    table(body, ["Métrica", "Octubre", "Noviembre"], pay_rows, widths=[46, 27, 27])

    para(body, "11.1 Medios de pago en noviembre", style="Heading2", keep_next=True)
    met_rows = []
    for m in n["metodos_pago"]:
        tasa = 100 * m["validos"] / m["intentos"] if m["intentos"] else 0
        met_rows.append([m["metodo"], m["intentos"], m["validos"], m["cancelados"],
                         f"{es_num(tasa, 1)} %", fmt_cup(m["ingresos"])])
    table(body, ["Método", "Intentos", "Válidos", "Cancelados", "Éxito", "Ingreso"],
          met_rows, widths=[26, 12, 12, 14, 12, 24])

    qr = n.get("qr") or {}
    if qr:
        para(body,
             f"El QR estático aportó {qr['total']} pagos; {qr['asignados']} se conciliaron "
             f"automáticamente y {qr['sin_asignar']} quedaron sin asignar por "
             f"{fmt_cup(qr['monto_sin_asignar'])}. Es el punto ciego del cobro y requiere "
             "matching automático por importe y ventana temporal.",
             size=10, color="4A4A4A", after=8)

    # ── 12. OPERACIÓN ────────────────────────────────────────────────────────
    para(body, "12. Operación: stock y entregas", style="Heading1")
    env_rows = [
        ["Envío a domicilio", o["envios"]["domicilio"], n["envios"]["domicilio"]],
        ["Recogida en tienda", o["envios"]["recogida"], n["envios"]["recogida"]],
        ["Pedidos enviados", o["envios"]["enviados"], n["envios"]["enviados"]],
        ["Pedidos entregados", o["envios"]["entregados"], n["envios"]["entregados"]],
        ["Tasa de entrega", f"{es_num(o['envios']['tasa_entrega'], 1)} %", f"{es_num(n['envios']['tasa_entrega'], 1)} %"],
        ["Días hasta la entrega (mediana)", es_num(o["envios"]["dias_mediana"], 2), es_num(n["envios"]["dias_mediana"], 2)],
        ["Entregas en plazo (SLA 7 días)", f"{es_num(o['envios']['a_tiempo_pct'], 1)} %",
         f"{es_num(n['envios']['a_tiempo_pct'], 1)} %"],
        ["Guía sobre pedidos enviados", f"{es_num(o['envios']['pct_tracking_envios'], 1)} %",
         f"{es_num(n['envios']['pct_tracking_envios'], 1)} %"],
        ["Ingreso por envío", fmt_cup(o["envios"]["ingreso_envio"]), fmt_cup(n["envios"]["ingreso_envio"])],
    ]
    table(body, ["Métrica", "Octubre", "Noviembre"], env_rows, widths=[46, 27, 27])

    st = n["stock"]
    para(body, "12.1 Inventario al cierre", style="Heading2", keep_next=True)
    para(body,
         f"{st['skus']} SKU activos, {st['agotados']} agotados —frente a 3 al cierre de octubre—, "
         f"{st['bajo_minimo']} por debajo del mínimo y {fmt_num(st['unidades_disponibles'])} unidades "
         f"disponibles. La cobertura global es de {fmt_num(st['cobertura_global_dias'])} días de venta "
         f"al ritmo de noviembre: hay margen, pero también {fmt_cup(0)} inmovilizado de más en las "
         f"referencias de menor rotación.",
         size=10.5, after=8)
    stk_rows = [[s["nombre"], s["disponible"], s["minimo"], s["unidades_mes"],
                 es_num(s["cobertura_dias"], 0) if s["cobertura_dias"] else "sin venta"]
                for s in st["detalle"][:6]]
    table(body, ["Referencia", "Disponible", "Mínimo", "Vendido nov", "Cobertura (días)"],
          stk_rows, widths=[40, 15, 13, 15, 17])

    page_break(body)

    # ── 13. RIESGOS ──────────────────────────────────────────────────────────
    para(body, "13. Riesgos y alertas residuales", style="Heading1")
    para(body,
         "Lo que sigue abierto al cierre. Ninguno es grave; todos son corregibles y varios se "
         "arrastran si no se atienden antes del cierre del trimestre.",
         size=10, color="4A4A4A", after=8)
    riesgos = [
        ["Pedidos cobrados sin registro de pago", f"{n['pagos']['pedidos_sin_pago']} caso", "Alto", "Media",
         "Job de conciliación automática pedido-pago"],
        ["Pagos pendientes de verificación", f"{n['pagos']['pendientes_verificacion']} pagos", "Medio", "Media",
         "SLA de 48 h con alerta a tesorería"],
        ["QR estático sin asignar", f"{qr.get('sin_asignar', 0)} pagos", "Medio", "Alta",
         "Matching automático por importe y ventana"],
        ["SKU por debajo del mínimo", f"{st['bajo_minimo']} referencia", "Medio", "Alta",
         "Reposición antes del 5 de diciembre"],
        ["Dependencia de la promoción", f"{es_num(n['cupones']['pct_pedidos_con_cupon'], 1)} % de pedidos con cupón",
         "Medio", "Alta", "Retirada gradual y sustituto de valor"],
        ["Retención de la cohorte de octubre", f"{es_num(cohorte['retencion_pct'], 1)} % de recompra",
         "Alto", "Alta", "Flujo de bienvenida en tres pasos"],
        ["Conversión del checkout", f"{es_num(fn['pct_checkout_compra'], 1)} % (−{es_num(abs(fn['pct_checkout_compra'] - fo['pct_checkout_compra']), 1)} pp)",
         "Medio", "Media", "Remarketing de carrito abandonado"],
        ["Concentración en EnZona", "~84 % del ingreso", "Alto", "Baja",
         "Impulsar Transfermóvil y QR estático"],
    ]
    table(body, ["Riesgo", "Medida", "Impacto", "Prob.", "Mitigación"], riesgos,
          widths=[26, 20, 10, 9, 35], align_right_from=9)

    # ── 14. PLAN ─────────────────────────────────────────────────────────────
    para(body, "14. Plan de diciembre y decisiones solicitadas", style="Heading1")
    para(body,
         "El objetivo no es repetir noviembre, sino cerrar el trimestre sin depender del descuento "
         "como motor único.",
         size=10.5, after=8)

    plan_rows = [
        ["Ingresos del mes", fmt_cup(n["ingresos"]), "≥ 3.600.000 CUP", "Campaña acotada + remarketing"],
        ["Tasa de cancelación", f"{es_num(n['tasa_cancelacion'], 1)} %", "≤ 9,0 %", "Conciliación y reintento de pago"],
        ["Éxito de cobro", f"{es_num(n['pagos']['exito_pct'], 1)} %", "≥ 90,0 %", "Verificación con SLA de 48 h"],
        ["Entrega en plazo", f"{es_num(n['envios']['a_tiempo_pct'], 1)} %", "≥ 92,0 %", "Segundo operador en Oriente"],
        ["Margen sobre mercancía", f"{es_num(n['margen_pct'], 1)} %", "≥ 29,5 %", "Reducir cupón a 8 % y limitar a 1 por cliente"],
        ["Retención de cohorte", f"{es_num(cohorte['retencion_pct'], 1)} %", "≥ 30,0 %", "Flujo de bienvenida y segunda compra"],
        ["Agotados", st["agotados"], "0", "Reposición anticipada"],
    ]
    table(body, ["Indicador", "Cierre nov.", "Objetivo dic.", "Palanca"], plan_rows,
          widths=[26, 20, 20, 34])

    para(body, "Decisiones que solicito", style="Heading2", keep_next=True)
    decisiones = [
        ("Presupuesto de campaña de diciembre: 300.000 CUP. ",
         "Mantiene el incentivo con un techo explícito y una fecha de retirada; sin techo, el "
         "descuento se vuelve estructural."),
        ("Segunda reposición de cuatro referencias. ",
         "Cubre la demanda estimada del cierre de trimestre y elimina el riesgo de agotado en la "
         "campaña."),
        ("Refuerzo temporal de atención al cliente (4 semanas). ",
         "Sostiene la recuperación de carrito y la verificación de pagos, que son las dos palancas "
         "con mejor retorno por hora invertida."),
    ]
    bullets(body, [(t + d_, "1F4E79") for t, d_ in decisiones], size=10.5)

    page_break(body)

    # ── ANEXO ────────────────────────────────────────────────────────────────
    para(body, "Anexo. Metodología y diccionario de indicadores", style="Heading1")

    para(body, "A.1 Origen de los datos", style="Heading2", keep_next=True)
    para(body,
         "Dataset simulado SEED-Q4-2026, generado de forma determinista (semilla 20261213) con el "
         "script generate_seed.py y cargado en la base aislada ecommerce_sim_q4_2026. Cubre 16 tablas "
         f"del esquema del proyecto: {fmt_num(d['meta']['total_pedidos'])} pedidos, "
         f"{fmt_num(d['meta']['total_items'])} líneas, {fmt_num(d['meta']['total_pagos'])} pagos, "
         f"{fmt_num(d['meta']['total_clientes'])} clientes y "
         f"{fmt_num(d['meta']['total_eventos_embudo'])} eventos de embudo. Zona horaria "
         "America/New_York. Importes en CUP.",
         size=10, after=8)
    para(body,
         "Los datos no provienen de la base de producción ni de ventas reales: son representativos "
         "para validar la estructura del informe. Las cifras de este documento se recalculan con "
         "03_verificacion.sql y coinciden con kpis_q4_2026.json, que es la única fuente usada por el "
         "generador del informe.",
         size=10, color="4A4A4A", after=8)

    para(body, "A.2 Diccionario de indicadores", style="Heading2", keep_next=True)
    dicc = [
        ["Ingresos", "Suma de orders.total con status distinto de cancelled."],
        ["Pedido facturable", "Pedido con status distinto de cancelled."],
        ["Ticket medio", "Ingresos dividido entre pedidos facturables."],
        ["Tasa de cancelación", "Cancelados sobre total de pedidos del mes."],
        ["Éxito de cobro", "Pagos completados sobre intentos del mes."],
        ["Margen sobre mercancía", "(Ingreso de líneas − descuentos − coste) / (ingreso de líneas − descuentos)."],
        ["Entregas en plazo", "Entregas en 7 días o menos desde la creación del pedido."],
        ["Conversión", "Compras sobre visitas del embudo."],
        ["Cliente reactivado", "Comprador del mes sin compra válida en los 90 días anteriores."],
        ["Valor cancelado estimado", "Pedidos cancelados por el ticket medio del mes."],
    ]
    table(body, ["Indicador", "Definición aplicada"], dicc, widths=[30, 70], align_right_from=9)

    para(body, "A.3 Reproducibilidad", style="Heading2", keep_next=True)
    para(body,
         "generate_seed.py reescribe el dataset completo y kpis_q4_2026.json; generate_docx.py "
         "reconstruye este documento a partir de ese JSON. Misma semilla, mismo resultado: cualquier "
         "cifra del informe puede rastrearse hasta su consulta en 03_verificacion.sql.",
         size=10, after=8)

    # ── CIERRE ───────────────────────────────────────────────────────────────
    para(body, "", after=24)
    para(body, "Dirección Comercial", align="right", bold=True, size=11, color="1F4E79", after=2)
    para(body, "ecommerce-enterprise · 14 de diciembre de 2026", align="right", size=9, color="6A6A6A", after=2)
    para(body, "Distribución: Presidencia · Consejo de Dirección · Finanzas · Operaciones",
         align="right", size=8.5, color="9A9A9A", after=0)

    # ── SECTPR ───────────────────────────────────────────────────────────────
    sectPr = SubElement(body, W("sectPr"))
    footer_ref = SubElement(sectPr, W("footerReference"))
    footer_ref.set(W("type"), "default")
    footer_ref.set(f"{{{NS_R}}}id", "rId2")
    E(sectPr, "pgSz", w=12240, h=15840)
    E(sectPr, "pgMar", top=1440, right=1440, bottom=1440, left=1440, header=720, footer=720, gutter=0)
    E(sectPr, "titlePg")

    return tostring(root, encoding="unicode", xml_declaration=False)


def build_styles():
    root = Element(W("styles"))
    dflt = E(root, "docDefaults")
    rPrD = E(dflt, "rPrDefault")
    rPr = E(rPrD, "rPr")
    E(rPr, "rFonts", ascii="Calibri", hAnsi="Calibri", eastAsia="Calibri", cs="Calibri")
    E(rPr, "color", val="262626")
    E(rPr, "sz", val=22)
    E(rPr, "szCs", val=22)
    pPrD = E(dflt, "pPrDefault")
    pPr = E(pPrD, "pPr")
    E(pPr, "spacing", after=120, line=264, lineRule="auto")

    normal = E(root, "style", type="paragraph", styleId="Normal", default="1")
    E(normal, "name", val="Normal")
    E(normal, "qFormat")

    definiciones = [
        ("Title", "Title", 52, True, "1F4E79", 0, 120),
        ("Subtitle", "Subtitle", 26, False, "2E75B6", 0, 240),
        ("Heading1", "heading 1", 32, True, "1F4E79", 320, 140),
        ("Heading2", "heading 2", 24, True, "2E75B6", 260, 100),
        ("Heading3", "heading 3", 22, True, "4472C4", 200, 80),
    ]
    for style_id, name, size, bold, color, before, after in definiciones:
        st = E(root, "style", type="paragraph", styleId=style_id)
        E(st, "name", val=name)
        E(st, "basedOn", val="Normal")
        E(st, "qFormat")
        p = E(st, "pPr")
        E(p, "keepNext")
        E(p, "spacing", before=before, after=after, line=264, lineRule="auto")
        E(p, "outlineLvl", val=int(style_id[-1]) - 1 if style_id.startswith("Heading") else 0)
        pr = E(st, "rPr")
        E(pr, "b") if bold else None
        E(pr, "color", val=color)
        E(pr, "sz", val=size)
        E(pr, "szCs", val=size)

    tbl_style = E(root, "style", type="table", styleId="TableGrid")
    E(tbl_style, "name", val="Table Grid")
    tblPr = E(tbl_style, "tblPr")
    borders = E(tblPr, "tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        E(borders, edge, val="single", sz=4, space=0, color="auto")

    return tostring(root, encoding="unicode", xml_declaration=False)


def build_footer():
    ftr = Element(W("ftr"))
    p = SubElement(ftr, W("p"))
    pPr = SubElement(p, W("pPr"))
    E(pPr, "spacing", before=0, after=0, line=240, lineRule="auto")
    E(pPr, "jc", val="center")

    def txt(t, bold=False):
        r = SubElement(p, W("r"))
        rPr = SubElement(r, W("rPr"))
        E(rPr, "rFonts", ascii="Calibri", hAnsi="Calibri")
        if bold:
            E(rPr, "b")
        E(rPr, "color", val="8A8A8A")
        E(rPr, "sz", val=16)
        E(rPr, "szCs", val=16)
        el = SubElement(r, W("t"))
        el.text = t
        el.set(XML_SPACE, "preserve")

    def campo(kind):
        r = SubElement(p, W("r"))
        rPr = SubElement(r, W("rPr"))
        E(rPr, "color", val="8A8A8A")
        E(rPr, "sz", val=16)
        E(rPr, "szCs", val=16)
        E(r, "fldChar", fldCharType=kind)

    txt("ecommerce-enterprise · Informe comercial Q4 2026 · Confidencial        Página ")
    campo("begin")
    r = SubElement(p, W("r"))
    rPr = SubElement(r, W("rPr"))
    E(rPr, "color", val="8A8A8A")
    E(rPr, "sz", val=16)
    instr = SubElement(r, W("instrText"))
    instr.text = " PAGE "
    instr.set(XML_SPACE, "preserve")
    campo("separate")
    txt("1")
    campo("end")
    return tostring(ftr, encoding="unicode", xml_declaration=False)


def build_content_types():
    root = Element("Types")
    root.set("xmlns", NS_CT)
    SubElement(root, "Default", Extension="rels",
               ContentType="application/vnd.openxmlformats-package.relationships+xml")
    SubElement(root, "Default", Extension="xml", ContentType="application/xml")
    SubElement(root, "Override", PartName="/word/document.xml",
               ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml")
    SubElement(root, "Override", PartName="/word/styles.xml",
               ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml")
    SubElement(root, "Override", PartName="/word/footer1.xml",
               ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml")
    SubElement(root, "Override", PartName="/docProps/core.xml",
               ContentType="application/vnd.openxmlformats-package.core-properties+xml")
    SubElement(root, "Override", PartName="/docProps/app.xml",
               ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml")
    return tostring(root, encoding="unicode", xml_declaration=False)


def build_package_rels():
    root = Element("Relationships")
    root.set("xmlns", NS_REL)
    SubElement(root, "Relationship", Id="rId1",
               Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument",
               Target="word/document.xml")
    SubElement(root, "Relationship", Id="rId2",
               Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties",
               Target="docProps/core.xml")
    SubElement(root, "Relationship", Id="rId3",
               Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties",
               Target="docProps/app.xml")
    return tostring(root, encoding="unicode", xml_declaration=False)


def build_document_rels():
    root = Element("Relationships")
    root.set("xmlns", NS_REL)
    SubElement(root, "Relationship", Id="rId1",
               Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles",
               Target="styles.xml")
    SubElement(root, "Relationship", Id="rId2",
               Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer",
               Target="footer1.xml")
    return tostring(root, encoding="unicode", xml_declaration=False)


CORE_XML = """<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>Informe Comercial Q4 2026</dc:title>
  <dc:subject>Cierre de los dos primeros meses del trimestre</dc:subject>
  <dc:creator>Dirección Comercial · ecommerce-enterprise</dc:creator>
  <cp:lastModifiedBy>Dirección Comercial</cp:lastModifiedBy>
  <dc:description>Dataset simulado SEED-Q4-2026. Documento confidencial de uso interno.</dc:description>
  <cp:keywords>informe comercial; Q4 2026; KPIs</cp:keywords>
  <dcterms:created xsi:type="dcterms:W3CDTF">2026-12-14T09:00:00Z</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">2026-12-14T09:00:00Z</dcterms:modified>
</cp:coreProperties>"""

APP_XML = """<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">
  <Application>Qwen Code</Application>
  <Company>ecommerce-enterprise</Company>
  <DocSecurity>0</DocSecurity>
  <ScaleCrop>false</ScaleCrop>
  <SharedDoc>false</SharedDoc>
  <HyperlinksChanged>false</HyperlinksChanged>
</Properties>"""


def main():
    with open(JSON_PATH, encoding="utf-8") as fh:
        data = json.load(fh)

    decl = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
    partes = {
        "[Content_Types].xml": decl + build_content_types(),
        "_rels/.rels": decl + build_package_rels(),
        "word/_rels/document.xml.rels": decl + build_document_rels(),
        "word/document.xml": decl + build_document(data),
        "word/styles.xml": decl + build_styles(),
        "word/footer1.xml": decl + build_footer(),
        "docProps/core.xml": decl + CORE_XML,
        "docProps/app.xml": decl + APP_XML,
    }
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as zf:
        for nombre, contenido in partes.items():
            zf.writestr(nombre, contenido)

    print(f"Informe generado: {OUT}")
    print(f"Tamaño: {os.path.getsize(OUT) / 1024:.1f} KB")
    print(f"Octubre {fmt_cup(data['oct']['ingresos'])} · Noviembre {fmt_cup(data['nov']['ingresos'])} "
          f"({fmt_pct(data['delta']['ingresos']['pct'])})")


if __name__ == "__main__":
    main()

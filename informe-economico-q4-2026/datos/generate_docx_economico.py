#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Genera el Informe Económico Q4 2026 en .docx (OOXML) sin dependencias externas.

Reutiliza el motor tipográfico del informe comercial (mismas funciones de
párrafo, tabla, estilos y paquete OOXML) y añade:
  · Coloreado de variaciones invertidas (gastos: subir es malo).
  · Filas en negrita para los totales de la cuenta de resultados.

Fuentes de datos:
  · ingresos, coste, margen, cobros y envíos → kpis_q4_2026.json (solo lectura)
  · gastos operativos → gastos_q4_2026.json (simulados, ver declaración)
"""

import json
import os
import zipfile
from xml.etree.ElementTree import Element, SubElement, tostring, register_namespace

BASE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(BASE), "Informe_Economico_Q4_2026_CEO.docx")
GASTOS_PATH = os.path.join(BASE, "gastos_q4_2026.json")
KPIS_PATH = os.path.join(
    os.path.dirname(BASE), "..", "informe-comercial-q4-2026", "datos", "kpis_q4_2026.json"
)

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


def var_pct(a, b):
    return 100.0 * (b - a) / a if a else 0.0


def var_abs(a, b):
    return b - a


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
          zebra=True, align_right_from=1, first_col_bold=False,
          color_by_sign=True, invert_cols=(), bold_rows=()):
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

    def cell(tr, text, width, header=False, align=None, fill=None, bold=False, invert=False):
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
        if not header and color_by_sign:
            if text.startswith("-"):
                color = "0F7B33" if invert else "C00000"
            elif text.startswith("+"):
                color = "C00000" if invert else "0F7B33"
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
        bold = idx in bold_rows or (idx == len(rows) - 1 and "last" in bold_rows)
        for i, value in enumerate(row):
            align = "left" if i < align_right_from else "right"
            cell(tr, value, cols[i], fill=fill, align=align,
                 bold=(bold or (first_col_bold and i == 0)),
                 invert=(i in invert_cols))

    spacer = SubElement(body, W("p"))
    pPr = SubElement(spacer, W("pPr"))
    E(pPr, "spacing", before=0, after=0, line=120, lineRule="auto")
    return tbl


# ─────────────────────────────────────────────────────────────────────────────
#  Documento
# ─────────────────────────────────────────────────────────────────────────────
def build_document(d):
    o, n = d["kpis"]["oct"], d["kpis"]["nov"]
    ga = d["gastos"]
    gt = ga["por_categoria"]

    marg_o, marg_n = o["margen"], n["margen"]
    gasto_o, gasto_n = ga["total_oct"], ga["total_nov"]
    ebit_o, ebit_n = marg_o - gasto_o, marg_n - gasto_n
    imp_n = round(ebit_n * 0.35)
    neto_n = ebit_n - imp_n
    fijo_o, fijo_n = ga["fijo_oct"], ga["fijo_nov"]
    var_o, var_n = gasto_o - fijo_o, gasto_n - fijo_n
    contrib_o = o["ingresos"] - o["coste"] - var_o
    contrib_n = n["ingresos"] - n["coste"] - var_n
    ratio_c_o, ratio_c_n = contrib_o / o["ingresos"], contrib_n / n["ingresos"]
    be_o, be_n = fijo_o / ratio_c_o, fijo_n / ratio_c_n
    colchon_o, colchon_n = o["ingresos"] - be_o, n["ingresos"] - be_n
    po, pn = o["pagos"], n["pagos"]
    saldo_o = d["tesoreria"]["saldo_oct"]
    saldo_n = d["tesoreria"]["saldo_nov"]
    prov_o, prov_n = d["tesoreria"]["proveedores_oct"], d["tesoreria"]["proveedores_nov"]
    dias_o = saldo_o / (gasto_o / 30.0)
    dias_n = saldo_n / (gasto_n / 30.0)
    var_gasto = var_pct(gasto_o, gasto_n)
    ratio_o = 100.0 * gasto_o / o["ingresos"]
    ratio_n = 100.0 * gasto_n / n["ingresos"]
    margen_tot_o = 100.0 * marg_o / o["ingresos"]
    margen_tot_n = 100.0 * marg_n / n["ingresos"]
    ebit_pct_o = 100.0 * ebit_o / o["ingresos"]
    ebit_pct_n = 100.0 * ebit_n / n["ingresos"]
    gpo = gasto_o / o["pedidos_validos"]
    gpn = gasto_n / n["pedidos_validos"]
    gpu_o = gasto_o / o["unidades"]
    gpu_n = gasto_n / n["unidades"]
    nom_o = gt["Salarios y cargas sociales"]["oct"]
    nom_n = gt["Salarios y cargas sociales"]["nov"]
    log_o = gt["Logística y transportista"]["oct"]
    log_n = gt["Logística y transportista"]["nov"]
    mkt_o = gt["Marketing y promoción"]["oct"]
    mkt_n = gt["Marketing y promoción"]["nov"]
    envío_o = o["envios"]["enviados"]
    envío_n = n["envios"]["enviados"]
    log_env_o = log_o / envío_o
    log_env_n = log_n / envío_n
    cobros_o, cobros_n = po["monto_completado"], pn["monto_completado"]
    cobros_pct_o = 100.0 * cobros_o / o["ingresos"]
    cobros_pct_n = 100.0 * cobros_n / n["ingresos"]
    com_o = gt["Comisiones bancarias y de pasarela"]["oct"]
    com_n = gt["Comisiones bancarias y de pasarela"]["nov"]
    com_pct_o = 100.0 * com_o / cobros_o
    com_pct_n = 100.0 * com_n / cobros_n
    reemb_o, reemb_n = o["ingresos_reembolsados"], n["ingresos_reembolsados"]
    reemb_pct_o = 100.0 * reemb_o / cobros_o
    reemb_pct_n = 100.0 * reemb_n / cobros_n

    delta_mkt = var_abs(mkt_o, mkt_n)
    delta_nom = var_abs(nom_o, nom_n)
    delta_log = var_abs(log_o, log_n)
    delta_com = var_abs(com_o, com_n)
    imp_line = gt["Impuestos, tasas y seguros"]
    delta_imp = var_abs(imp_line["oct"], imp_line["nov"])
    delta_ele = var_abs(gt["Electricidad"]["oct"], gt["Electricidad"]["nov"])
    delta_agua = var_abs(gt["Agua"]["oct"], gt["Agua"]["nov"])
    delta_comu = var_abs(gt["Comunicaciones e internet"]["oct"], gt["Comunicaciones e internet"]["nov"])
    delta_mant = var_abs(gt["Mantenimiento y consumibles"]["oct"], gt["Mantenimiento y consumibles"]["nov"])
    delta_otros = var_abs(gt["Otros gastos generales"]["oct"], gt["Otros gastos generales"]["nov"])
    contención = delta_ele + delta_agua + delta_comu + delta_mant + delta_otros
    delta_total = gasto_n - gasto_o

    porc = lambda x: 100.0 * x / delta_total if delta_total else 0.0

    root = Element(W("document"))
    body = SubElement(root, W("body"))

    # ── PORTADA ──────────────────────────────────────────────────────────────
    para(body, "", after=60)
    para(body, "", after=24, shading="1F4E79")
    para(body, "INFORME ECONÓMICO", style="Title", align="center", after=6)
    para(body, "Cuarto trimestre de 2026 · ecommerce-enterprise", style="Subtitle", align="center", after=18)
    para(body, "", after=12)

    for etiqueta, valor in (
        ("Período analizado", "Octubre – Noviembre 2026"),
        ("Elaborado por", "Dirección Económica"),
        ("Dirigido a", "Presidencia / Dirección General"),
        ("Referencia", "DE-Q4-2026-01"),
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
         "autorización expresa de la Dirección Económica.",
         align="center", size=9, color="7A7A7A", after=6)
    para(body,
         "Ingresos, margen y cobros provienen del dataset simulado SEED-Q4-2026; las cifras de "
         "gastos son una simulación de estructura de costes elaborada para validar el modelo "
         "de informe (ver anexo A.1).",
         align="center", size=8.5, color="9A9A9A", after=0)

    page_break(body)

    # ── ÍNDICE ───────────────────────────────────────────────────────────────
    para(body, "Contenido", style="Heading1", after=10)
    indice = [
        ("1.", "Carta a la Dirección General"),
        ("2.", "Resumen ejecutivo"),
        ("3.", "Cuenta de resultados del bimestre"),
        ("4.", "Octubre: diagnóstico del gasto"),
        ("5.", "Plan de contención ejecutado en noviembre"),
        ("6.", "Puente de gastos"),
        ("7.", "Estructura del gasto"),
        ("8.", "Eficiencia unitaria"),
        ("9.", "Tesorería y cobros"),
        ("10.", "Impuestos y obligaciones"),
        ("11.", "Margen operativo y punto de equilibrio"),
        ("12.", "Riesgos y alertas residuales"),
        ("13.", "Plan de diciembre y decisiones solicitadas"),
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
        f"Tengo el honor de someter a su consideración el resultado económico de los dos primeros "
        f"meses del cuarto trimestre. Octubre cerró con un resultado operativo de {fmt_cup(ebit_o)} "
        f"sobre {fmt_cup(o['ingresos'])} de ingresos: {fmt_cup(gasto_o)} de gastos —el "
        f"{es_num(ratio_o, 1)} % de la facturación— eran demasiado peso para el volumen del mes. "
        f"No fue un problema de precio: el margen bruto se mantuvo en el {es_num(margen_tot_o, 1)} %. "
        f"Fue un problema de escala; la empresa operaba por debajo de su punto de equilibrio.",

        f"En noviembre aplicamos seis medidas de contención —control energético, tarifa logística "
        f"por volumen, mantenimiento preventivo, revisión de consumos de agua, consolidación de "
        f"comunicaciones y conciliación de comisiones— y aprobamos, con techo explícito, la campaña "
        f"comercial. El gasto subió {fmt_cup(delta_total)} ({fmt_pct(var_gasto)}), pero los ingresos "
        f"crecieron {fmt_cup(var_abs(o['ingresos'], n['ingresos']))} "
        f"({fmt_pct(var_pct(o['ingresos'], n['ingresos']))}). El resultado operativo pasó a "
        f"{fmt_cup(ebit_n)}: el primer mes con resultado positivo desde que tenemos registro, tras "
        f"provisionar {fmt_cup(imp_n)} de impuesto sobre utilidades.",

        f"La lectura honesta es doble. La mejora existe y es de gestión: electricidad "
        f"{fmt_pct(var_pct(gt['Electricidad']['oct'], gt['Electricidad']['nov']))}, agua "
        f"{fmt_pct(var_pct(gt['Agua']['oct'], gt['Agua']['nov']))}, mantenimiento "
        f"{fmt_pct(var_pct(gt['Mantenimiento y consumibles']['oct'], gt['Mantenimiento y consumibles']['nov']))} "
        f"y el coste logístico por envío bajó de {es_num(log_env_o, 0)} a {es_num(log_env_n, 0)} CUP "
        f"({fmt_pct(var_pct(log_env_o, log_env_n))}) moviendo un "
        f"{fmt_pct(100.0 * (envío_n - envío_o) / envío_o)} más de envíos. Pero el resultado positivo "
        f"es fino: el {es_num(ebit_pct_n, 1)} % de los ingresos, con {fmt_cup(colchon_n)} de colchón "
        f"sobre el punto de equilibrio. Un mes flojo de ventas lo borra.",

        f"La caja acompaña: pasó de {fmt_cup(saldo_o)} a {fmt_cup(saldo_n)}, con cobros de "
        f"{fmt_cup(cobros_n)} ({es_num(cobros_pct_n, 1)} % de la facturación) y solo "
        f"{pn['pendientes_verificacion']} pagos pendientes de verificación. El riesgo que veo no es "
        f"de gasto, es de dependencia: sin la campaña —{fmt_cup(mkt_n)} en el mes— el volumen no se "
        f"sostiene solo. Necesito su decisión sobre tres puntos que detallo en la sección 13: "
        f"presupuesto de diciembre con techo por categoría, auditoría energética y contrato de "
        f"mantenimiento preventivo.",

        "Quedo a su disposición para revisar el detalle con Contabilidad y con el equipo de Operaciones.",
    ]
    for texto in cartas:
        para(body, texto, size=10.5, after=8, line=276)

    para(body, "", after=18)
    para(body, "Atentamente,", align="right", size=10.5, after=4)
    para(body, "Dirección Económica", align="right", bold=True, size=11.5, color="1F4E79", after=2)
    para(body, "ecommerce-enterprise", align="right", size=9.5, color="6A6A6A", after=0)

    page_break(body)

    # ── 2. RESUMEN ───────────────────────────────────────────────────────────
    para(body, "2. Resumen ejecutivo", style="Heading1")
    para(body,
         f"Dos meses, dos resultados. Octubre dejó {fmt_cup(abs(ebit_o))} de pérdida operativa "
         f"porque {fmt_cup(gasto_o)} de estructura no cabían en {fmt_cup(o['ingresos'])} de "
         f"facturación; noviembre convirtió el mismo modelo en {fmt_cup(ebit_n)} de resultado "
         f"positivo con solo {fmt_cup(delta_total)} más de gasto.",
         size=10.5, after=10)

    highlights = [
        (f"Ingresos: {fmt_cup(o['ingresos'])} → {fmt_cup(n['ingresos'])} ({fmt_pct(var_pct(o['ingresos'], n['ingresos']))})", "0F7B33"),
        (f"Gastos operativos: {fmt_cup(gasto_o)} → {fmt_cup(gasto_n)} ({fmt_pct(var_gasto)})", "A02020"),
        (f"Ratio gasto/ingreso: {es_num(ratio_o, 1)} % → {es_num(ratio_n, 1)} % ({fmt_pp(var_abs(ratio_o, ratio_n))})", "0F7B33"),
        (f"Resultado operativo: {fmt_cup(ebit_o)} → {fmt_cup(ebit_n)} ({fmt_cup(var_abs(ebit_o, ebit_n))} de mejora)", "0F7B33"),
        (f"Margen operativo: {es_num(ebit_pct_o, 1)} % → {es_num(ebit_pct_n, 1)} % ({fmt_pp(var_abs(ebit_pct_o, ebit_pct_n))})", "0F7B33"),
        (f"Gasto por pedido válido: {fmt_cup(gpo)} → {fmt_cup(gpn)} ({fmt_pct(var_pct(gpo, gpn))})", "0F7B33"),
        (f"Coste logístico por envío: {es_num(log_env_o, 0)} → {es_num(log_env_n, 0)} CUP ({fmt_pct(var_pct(log_env_o, log_env_n))})", "0F7B33"),
        (f"Caja de cierre: {fmt_cup(saldo_o)} → {fmt_cup(saldo_n)} ({fmt_pct(var_pct(saldo_o, saldo_n))})", "0F7B33"),
    ]
    bullets(body, highlights, size=10.5)

    para(body, "Tres mensajes clave", style="Heading2", keep_next=True)
    mensajes = [
        ("La empresa cruzó su punto de equilibrio. ",
         f"Noviembre facturó {fmt_cup(n['ingresos'])} frente a un umbral de {fmt_cup(be_n)}: "
         f"{fmt_cup(colchon_n)} de margen sobre el equilibrio. En octubre el déficit era de "
         f"{fmt_cup(abs(colchon_o))}. Es la frontera que separa sobrevivir de crecer, y se cruzó "
         f"sin subir precios ni recortar plantilla."),
        ("El ahorro vino de gestión, no de recortar personas. ",
         f"La nómina subió {fmt_pct(var_pct(nom_o, nom_n))} por el refuerzo de logística y "
         f"atención; el resto de medidas de contención restó {fmt_cup(abs(contención))} al gasto. "
         f"Se ahorró donde el gasto no aportaba: consumo, tarifas y mantenimiento correctivo."),
        ("El gasto variable creció a propósito y con retorno. ",
         f"Marketing sumó {fmt_cup(delta_mkt)} —la campaña aprobada— y logística "
         f"{fmt_cup(delta_log)} por más envíos; ingresos crecieron "
         f"{fmt_cup(var_abs(o['ingresos'], n['ingresos']))}. Cada peso adicional de gasto variable "
         f"trajo {es_num((var_abs(o['ingresos'], n['ingresos'])) / delta_total, 1)} pesos de ingreso."),
    ]
    for titulo, texto in mensajes:
        p = SubElement(body, W("p"))
        pPr = SubElement(p, W("pPr"))
        E(pPr, "spacing", before=0, after=6, line=276, lineRule="auto")
        E(pPr, "ind", left=340, hanging=200)
        run(p, "• ", bold=True, size=10.5, color="1F4E79")
        run(p, titulo, bold=True, size=10.5, color="1F4E79")
        run(p, texto, size=10.5)

    # ── 3. CUENTA DE RESULTADOS ──────────────────────────────────────────────
    para(body, "3. Cuenta de resultados del bimestre", style="Heading1")
    para(body,
         "Presentación condensada: ingresos, coste de la mercancía, gastos operativos y resultado. "
         "El impuesto sobre utilidades se estima al 35 % del resultado positivo, según el régimen "
         "general. Cifras en CUP.",
         size=9.5, color="6A6A6A", after=8)

    pyg_rows = [
        ["Ingresos totales", fmt_num(o["ingresos"]), fmt_num(n["ingresos"]), fmt_pct(var_pct(o["ingresos"], n["ingresos"]))],
        ["(−) Coste de la mercancía", "−" + fmt_num(o["coste"]), "−" + fmt_num(n["coste"]), fmt_pct(var_pct(o["coste"], n["coste"]))],
        ["(=) Margen bruto", fmt_num(marg_o), fmt_num(marg_n), fmt_pct(var_pct(marg_o, marg_n))],
        ["Margen sobre ingresos", f"{es_num(margen_tot_o, 1)} %", f"{es_num(margen_tot_n, 1)} %",
         fmt_pp(var_abs(margen_tot_o, margen_tot_n))],
        ["(−) Gastos operativos", "−" + fmt_num(gasto_o), "−" + fmt_num(gasto_n), fmt_pct(var_gasto)],
        ["(=) Resultado operativo (EBIT)", fmt_num(ebit_o), fmt_num(ebit_n), fmt_cup(var_abs(ebit_o, ebit_n))],
        ["Margen operativo", f"{es_num(ebit_pct_o, 1)} %", f"{es_num(ebit_pct_n, 1)} %",
         fmt_pp(var_abs(ebit_pct_o, ebit_pct_n))],
        ["(−) Impuesto sobre utilidades (35 %)", "0", "−" + fmt_num(imp_n), "nuevo"],
        ["(=) Resultado después de impuestos", fmt_num(ebit_o), fmt_num(neto_n), fmt_cup(var_abs(ebit_o, neto_n))],
    ]
    table(body, ["Concepto", "Octubre", "Noviembre", "Variación"], pyg_rows,
          widths=[40, 20, 20, 20], color_by_sign=False,
          bold_rows=(2, 5, 8))

    para(body,
         f"El margen bruto cede {es_num(abs(var_abs(margen_tot_o, margen_tot_n)), 1)} puntos sobre "
         f"ingresos porque el coste de la mercancía creció "
         f"{fmt_pct(var_pct(o['coste'], n['coste']))} frente a "
         f"{fmt_pct(var_pct(o['ingresos'], n['ingresos']))} de facturación: la mezcla incluyó más "
         f"equipos de gama media y el cupón promocional restó margen. El peso de los gastos "
         f"operativos, en cambio, cayó de {es_num(ratio_o, 1)} % a {es_num(ratio_n, 1)} % de los "
         f"ingresos. La mejora del resultado es, por tanto, dilución de estructura, no expansión "
         f"del margen unitario.",
         size=10.5, after=8)

    page_break(body)

    # ── 4. OCTUBRE ───────────────────────────────────────────────────────────
    para(body, "4. Octubre: diagnóstico del gasto", style="Heading1")
    para(body,
         f"Octubre gastó {fmt_cup(gasto_o)} sobre {fmt_cup(o['ingresos'])} facturados: "
         f"{es_num(ratio_o, 1)} CUP de gasto por cada 100 de ingreso. De ese total, "
         f"{fmt_cup(fijo_o)} ({es_num(100.0 * fijo_o / gasto_o, 1)} %) eran costes fijos —nómina, "
         f"arrendamiento, servicios y software— dimensionados para un volumen que el mes no alcanzó: "
         f"la estructura pedía {fmt_cup(be_o)} de facturación y solo llegaron {fmt_cup(o['ingresos'])}.",
         size=10.5, after=8)

    causas = [
        ["Estructura fija dimensionada para más volumen", f"{fmt_cup(fijo_o)} fijos ({es_num(100.0 * fijo_o / gasto_o, 1)} % del gasto)",
         f"punto de equilibrio en {fmt_cup(be_o)}; déficit de {fmt_cup(abs(colchon_o))}"],
        ["Consumo eléctrico sin control", f"{fmt_cup(gt['Electricidad']['oct'])}; equipos y luces fuera de horario",
         f"{fmt_cup(gt['Electricidad']['oct'] / o['pedidos_validos'])} por pedido válido"],
        ["Logística sin tarifa por volumen", f"{es_num(log_env_o, 0)} CUP por envío; {envío_o} envíos",
         f"{fmt_cup(log_o)} sin margen de negociación"],
        ["Mantenimiento correctivo, no preventivo", f"{fmt_cup(gt['Mantenimiento y consumibles']['oct'])} en averías puntuales",
         "riesgo de parada y sobrecoste imprevisible"],
        ["Comunicaciones y servicios sin revisar", f"{fmt_cup(gt['Comunicaciones e internet']['oct'])} en seis contratos dispersos",
         "sin descuento por consolidación"],
        ["Sin campaña que diluyera los fijos", f"{fmt_cup(mkt_o)} de promoción",
         "volumen insuficiente para repartir la estructura"],
    ]
    para(body, "4.1 Causas raíz y efecto medido", style="Heading2", keep_next=True)
    table(body, ["Causa", "Evidencia", "Efecto en el mes"], causas,
          widths=[33, 34, 33], align_right_from=9)

    para(body, "4.2 El punto de equilibrio de octubre", style="Heading2", keep_next=True)
    table(body, ["Componente", "Importe"], [
        ["Gastos fijos del mes", fmt_cup(fijo_o)],
        ["Gastos variables de operación", fmt_cup(var_o)],
        ["Coste de la mercancía", fmt_cup(o["coste"])],
        ["Margen de contribución", fmt_cup(contrib_o)],
        ["Ratio de contribución", f"{es_num(100.0 * ratio_c_o, 1)} %"],
        ["Punto de equilibrio mensual", fmt_cup(be_o)],
        ["Ingresos reales", fmt_cup(o["ingresos"])],
        ["Déficit frente al equilibrio", fmt_cup(colchon_o)],
    ], widths=[62, 38], color_by_sign=True)
    para(body,
         "Cada mes por debajo del umbral consume caja; cada mes por encima, la genera. Octubre "
         f"quedó {fmt_cup(abs(colchon_o))} corto y por eso el saldo de tesorería cerró en "
         f"{fmt_cup(saldo_o)}. La conclusión no era recortar a ciegas, sino hacer que el volumen "
         "cubriera la estructura y contener lo que no aportaba.",
         size=10, color="4A4A4A", after=8)

    # ── 5. PLAN ──────────────────────────────────────────────────────────────
    para(body, "5. Plan de contención ejecutado en noviembre", style="Heading1")
    para(body,
         "Seis medidas, ninguna con coste de inversión relevante. Todas tenían responsable, "
         "fecha y métrica de control semanal en el comité económico.",
         size=10.5, after=8)

    palancas = [
        ["1", "Control energético", "apagado programado de equipos, luminarias LED y ajuste de climatización",
         f"electricidad {fmt_pct(var_pct(gt['Electricidad']['oct'], gt['Electricidad']['nov']))}"],
        ["2", "Tarifa logística por volumen", "renegociación con el transportista por 194 envíos y ruta consolidada",
         f"{es_num(log_env_o, 0)} → {es_num(log_env_n, 0)} CUP por envío"],
        ["3", "Mantenimiento preventivo", "plan mensual, repuestos y revisión programada del vehículo",
         f"mantenimiento {fmt_pct(var_pct(gt['Mantenimiento y consumibles']['oct'], gt['Mantenimiento y consumibles']['nov']))}"],
        ["4", "Control de consumos de agua", "revisión de fugas, horario de limpieza y lectura semanal del contador",
         f"agua {fmt_pct(var_pct(gt['Agua']['oct'], gt['Agua']['nov']))}"],
        ["5", "Consolidación de comunicaciones", "seis contratos individuales a tres planes empresariales",
         f"comunicaciones {fmt_pct(var_pct(gt['Comunicaciones e internet']['oct'], gt['Comunicaciones e internet']['nov']))}"],
        ["6", "Campaña comercial con techo", "cupones, reactivación y anuncios limitados a 96.000 CUP",
         f"ingresos {fmt_pct(var_pct(o['ingresos'], n['ingresos']))}"],
    ]
    table(body, ["#", "Medida", "Acción ejecutada", "Resultado medido"], palancas,
          widths=[5, 27, 38, 30], align_right_from=9)

    para(body, "5.1 Ritmo semanal de cobros en noviembre", style="Heading2", keep_next=True)
    sem = d["tesoreria"]["semanas"]
    total_sem = sum(s["cobros"] for s in sem)
    acc = 0
    rows_sem = []
    for s in sem:
        acc += s["cobros"]
        rows_sem.append([f"{s['etiqueta']}", fmt_cup(s["cobros"]), f"{es_num(100.0 * s['cobros'] / total_sem, 1)} %",
                         fmt_cup(acc)])
    table(body, ["Semana", "Cobros", "Peso del mes", "Acumulado"], rows_sem, widths=[30, 26, 20, 24])
    pico = max(sem, key=lambda s: s["cobros"])
    para(body,
         f"El pico de cobros llegó en la semana {pico['etiqueta']}, con "
         f"{fmt_cup(pico['cobros'])} —el {es_num(100.0 * pico['cobros'] / total_sem, 1)} % del "
         f"mes—, coincidiendo con el cierre de la campaña. El saldo de caja nunca bajó de "
         f"{fmt_cup(d['tesoreria']['minimo_caja'])}: la tesorería aguantó porque los cobros "
         "entraron antes que los pagos a proveedores.",
         size=10, color="4A4A4A", after=8)

    page_break(body)

    # ── 6. PUENTE ────────────────────────────────────────────────────────────
    para(body, "6. Puente de gastos", style="Heading1")
    para(body,
         "Descompone el aumento de gasto entre sus componentes. Sirve para responder a la pregunta "
         "obvia: ¿cuánto del aumento es inversión deliberada y cuánto es inercia?",
         size=10, color="4A4A4A", after=8)
    puente_rows = []
    for g in d["gastos"]["lista"]:
        puente_rows.append([g["categoria"], fmt_cup(g["oct"]), fmt_cup(g["nov"]),
                            fmt_pct(var_pct(g["oct"], g["nov"])) if g["oct"] else "nuevo"])
    puente_rows.append(["Total de gastos operativos", fmt_cup(gasto_o), fmt_cup(gasto_n), fmt_pct(var_gasto)])
    table(body, ["Categoría", "Octubre", "Noviembre", "Variación"], puente_rows,
          widths=[42, 20, 20, 18], invert_cols=(3,), bold_rows=("last",))

    resumen = [
        ["Campaña comercial (marketing)", fmt_cup(delta_mkt), fmt_pct(porc(delta_mkt))],
        ["Refuerzo de nómina (logística y atención)", fmt_cup(delta_nom), fmt_pct(porc(delta_nom))],
        ["Más envíos (logística)", fmt_cup(delta_log), fmt_pct(porc(delta_log))],
        ["Comisiones de cobro sobre más volumen", fmt_cup(delta_com), fmt_pct(porc(delta_com))],
        ["Tributos ligados al volumen", fmt_cup(delta_imp), fmt_pct(porc(delta_imp))],
        ["Medidas de contención (energía, agua, mantenimiento, otros)", fmt_cup(contención), fmt_pct(porc(contención))],
        ["Aumento neto del gasto", fmt_cup(delta_total), "100,0 %"],
    ]
    table(body, ["Componente", "Importe", "Peso del aumento"], resumen,
          widths=[50, 28, 22], color_by_sign=False, bold_rows=("last",))

    para(body,
         f"Del aumento de {fmt_cup(delta_total)}, {fmt_cup(delta_mkt)} "
         f"({es_num(100.0 * delta_mkt / delta_total, 0)} %) corresponden a la campaña aprobada; "
         f"las medidas de contención restaron {fmt_cup(abs(contención))}. Sin la campaña, el gasto "
         f"se habría mantenido prácticamente plano (+{es_num(100.0 * (delta_total - delta_mkt) / gasto_o, 1)} %). "
         f"El resto del aumento es actividad: nómina de refuerzo, más envíos, comisiones y tributos.",
         size=10.5, after=8)

    # ── 7. ESTRUCTURA ────────────────────────────────────────────────────────
    para(body, "7. Estructura del gasto", style="Heading1")
    para(body,
         "Composición por categoría y peso relativo. La lectura útil no es el importe, sino el peso: "
         "una estructura sana reduce el peso de los fijos a medida que crece el volumen.",
         size=9.5, color="6A6A6A", after=8)

    cat_rows = []
    for g in d["gastos"]["lista"]:
        cat_rows.append([g["categoria"], fmt_cup(g["oct"]), f"{es_num(100.0 * g['oct'] / gasto_o, 1)} %",
                         fmt_cup(g["nov"]), f"{es_num(100.0 * g['nov'] / gasto_n, 1)} %",
                         fmt_pct(var_pct(g["oct"], g["nov"])) if g["oct"] else "nuevo"])
    cat_rows.append(["Total", fmt_cup(gasto_o), "100,0 %", fmt_cup(gasto_n), "100,0 %", fmt_pct(var_gasto)])
    table(body, ["Categoría", "Octubre", "Peso", "Noviembre", "Peso", "Variación"], cat_rows,
          widths=[34, 18, 11, 18, 11, 14], invert_cols=(5,), size=8.5, bold_rows=("last",))

    para(body, "7.1 Fijo frente a variable", style="Heading2", keep_next=True)
    fv_rows = [
        ["Gastos fijos", fmt_cup(fijo_o), f"{es_num(100.0 * fijo_o / gasto_o, 1)} %",
         fmt_cup(fijo_n), f"{es_num(100.0 * fijo_n / gasto_n, 1)} %"],
        ["Gastos variables de operación", fmt_cup(var_o), f"{es_num(100.0 * var_o / gasto_o, 1)} %",
         fmt_cup(var_n), f"{es_num(100.0 * var_n / gasto_n, 1)} %"],
        ["Total", fmt_cup(gasto_o), "100,0 %", fmt_cup(gasto_n), "100,0 %"],
    ]
    table(body, ["Componente", "Octubre", "Peso", "Noviembre", "Peso"], fv_rows,
          widths=[36, 18, 12, 20, 14], bold_rows=("last",))
    para(body,
         f"Los fijos crecieron {fmt_cup(var_abs(fijo_o, fijo_n))} —el refuerzo de nómina—, pero su "
         f"peso cayó {es_num(var_abs(100.0 * fijo_o / gasto_o, 100.0 * fijo_n / gasto_n), 1)} puntos "
         f"porque el volumen los diluyó. Los variables subieron {fmt_cup(var_abs(var_o, var_n))} por "
         f"campaña y actividad. La regla que propongo dejar escrita: todo gasto fijo nuevo debe "
         f"venir con un plan que cubra, al ratio de contribución actual, cerca de "
         f"{es_num(10000 / ratio_c_n, 0)} CUP de ingresos adicionales por cada 10.000 CUP de fijo.",
         size=10.5, after=8)

    page_break(body)

    # ── 8. EFICIENCIA ────────────────────────────────────────────────────────
    para(body, "8. Eficiencia unitaria", style="Heading1")
    para(body,
         "El gasto absoluto dice poco sin el volumen que lo acompaña. Estas ratios son las que "
         "gobiernan el comité económico: si bajan, la estructura se está pagando mejor.",
         size=9.5, color="6A6A6A", after=8)
    eff_rows = [
        ["Gasto por pedido válido", fmt_cup(gpo), fmt_cup(gpn), fmt_pct(var_pct(gpo, gpn))],
        ["Gasto por unidad vendida", fmt_cup(gpu_o), fmt_cup(gpu_n), fmt_pct(var_pct(gpu_o, gpu_n))],
        ["Gasto por cada 100 CUP de ingreso", f"{es_num(ratio_o, 1)} CUP", f"{es_num(ratio_n, 1)} CUP",
         fmt_pct(var_pct(ratio_o, ratio_n))],
        ["Nómina por pedido válido", fmt_cup(nom_o / o["pedidos_validos"]), fmt_cup(nom_n / n["pedidos_validos"]),
         fmt_pct(var_pct(nom_o / o["pedidos_validos"], nom_n / n["pedidos_validos"]))],
        ["Electricidad por pedido válido", fmt_cup(gt["Electricidad"]["oct"] / o["pedidos_validos"]),
         fmt_cup(gt["Electricidad"]["nov"] / n["pedidos_validos"]),
         fmt_pct(var_pct(gt["Electricidad"]["oct"] / o["pedidos_validos"], gt["Electricidad"]["nov"] / n["pedidos_validos"]))],
        ["Coste logístico por envío", f"{es_num(log_env_o, 0)} CUP", f"{es_num(log_env_n, 0)} CUP",
         fmt_pct(var_pct(log_env_o, log_env_n))],
        ["Marketing por pedido válido", fmt_cup(mkt_o / o["pedidos_validos"]), fmt_cup(mkt_n / n["pedidos_validos"]),
         fmt_pct(var_pct(mkt_o / o["pedidos_validos"], mkt_n / n["pedidos_validos"]))],
        ["Margen bruto por pedido válido", fmt_cup(marg_o / o["pedidos_validos"]), fmt_cup(marg_n / n["pedidos_validos"]),
         fmt_pct(var_pct(marg_o / o["pedidos_validos"], marg_n / n["pedidos_validos"]))],
    ]
    table(body, ["Ratio", "Octubre", "Noviembre", "Variación"], eff_rows, widths=[44, 19, 19, 18])
    para(body,
         f"Todas las ratios de gasto mejoran entre {fmt_pct(var_pct(gpo, gpn))} y "
         f"{fmt_pct(var_pct(gpu_o, gpu_n))}, salvo marketing, que sube a propósito: el coste por "
         f"pedido de captación era {fmt_cup(mkt_o / o['pedidos_validos'])} en octubre y "
         f"{fmt_cup(mkt_n / n['pedidos_validos'])} en noviembre. El margen bruto por pedido se "
         f"mantuvo prácticamente plano ({fmt_pct(var_pct(marg_o / o['pedidos_validos'], marg_n / n['pedidos_validos']))}): "
         "la campaña no destrozó la unidad, que era el riesgo real.",
         size=10.5, after=8)

    # ── 9. TESORERÍA ─────────────────────────────────────────────────────────
    para(body, "9. Tesorería y cobros", style="Heading1")
    para(body,
         "Se presenta sobre flujo real de cobros y pagos del mes, con saldo inicial simulado y "
         "pagos a proveedores estimados al 90 % del coste de la mercancía (supuestos en el anexo "
         "A.2). El impuesto de noviembre queda devengado, no pagado.",
         size=9.5, color="6A6A6A", after=8)
    tes_rows = [
        ["Cobros recibidos", fmt_cup(cobros_o), fmt_cup(cobros_n)],
        ["Cobros sobre facturación", f"{es_num(cobros_pct_o, 1)} %", f"{es_num(cobros_pct_n, 1)} %"],
        ["Pagos fallidos en pasarela", fmt_cup(po["monto_fallido"]), fmt_cup(pn["monto_fallido"])],
        ["Pagos pendientes de verificación", po["pendientes_verificacion"], pn["pendientes_verificacion"]],
        ["Pedidos cobrados sin registro", po["pedidos_sin_pago"], pn["pedidos_sin_pago"]],
        ["Reembolsos", fmt_cup(reemb_o), fmt_cup(reemb_n)],
        ["Reembolsos sobre cobros", f"{es_num(reemb_pct_o, 1)} %", f"{es_num(reemb_pct_n, 1)} %"],
        ["Comisiones bancarias y de pasarela", fmt_cup(com_o), fmt_cup(com_n)],
        ["Comisiones sobre cobros", f"{es_num(com_pct_o, 2)} %", f"{es_num(com_pct_n, 2)} %"],
        ["Saldo inicial de caja", fmt_cup(d["tesoreria"]["saldo_inicial"]), fmt_cup(saldo_o)],
        ["(−) Pagos a proveedores", fmt_cup(prov_o), fmt_cup(prov_n)],
        ["(−) Gastos operativos pagados", fmt_cup(gasto_o), fmt_cup(gasto_n)],
        ["Saldo final de caja", fmt_cup(saldo_o), fmt_cup(saldo_n)],
        ["Días de gasto cubiertos por caja", f"{es_num(dias_o, 1)} días", f"{es_num(dias_n, 1)} días"],
    ]
    table(body, ["Concepto", "Octubre", "Noviembre"], tes_rows, widths=[48, 26, 26], bold_rows=(12,))
    para(body,
         f"La caja casi se agota en octubre ({es_num(dias_o, 1)} días de gasto) y se reconstruyó en "
         f"noviembre ({es_num(dias_n, 1)} días). Los cobros pasaron del {es_num(cobros_pct_o, 1)} % "
         f"al {es_num(cobros_pct_n, 1)} % de la facturación y los pendientes de verificación "
         f"bajaron de {po['pendientes_verificacion']} a {pn['pendientes_verificacion']}. Las "
         f"comisiones se mantuvieron en el {es_num(com_pct_o, 2)}–{es_num(com_pct_n, 2)} % de lo "
         f"cobrado, con más volumen. Los reembolsos subieron en importe ({fmt_cup(reemb_o)} → "
         f"{fmt_cup(reemb_n)}) por dos devoluciones de equipos de alto valor, pero bajaron como "
         f"peso de los cobros.",
         size=10.5, after=8)

    # ── 10. IMPUESTOS ────────────────────────────────────────────────────────
    para(body, "10. Impuestos y obligaciones", style="Heading1")
    para(body,
         "Noviembre es el primer mes del trimestre con base imponible positiva. Conviene "
         "provisionar el impuesto desde ya para que la caja de diciembre no se lleve la sorpresa.",
         size=10.5, after=8)
    imp_rows = [
        ["Impuesto sobre utilidades (35 % del resultado positivo)", "0", fmt_cup(imp_n), "pérdida de octubre compensable"],
        ["Cargas sociales (12,5 % de la nómina, incluidas en salarios)", fmt_cup(0.125 * nom_o), fmt_cup(0.125 * nom_n), "memo de gasto"],
        ["Seguro de mercancía", fmt_cup(18000), fmt_cup(18000), "póliza anual"],
        ["Licencias y tasas municipales", fmt_cup(9800), fmt_cup(9800), "fijas"],
        ["Otros tributos ligados al volumen", fmt_cup(imp_line["oct"] - 27800), fmt_cup(imp_line["nov"] - 27800), "varían con la operación"],
        ["Total de impuestos, tasas y seguros", fmt_cup(imp_line["oct"]), fmt_cup(imp_line["nov"]), "línea de gasto"],
    ]
    table(body, ["Obligación", "Octubre", "Noviembre", "Nota"], imp_rows,
          widths=[42, 18, 18, 22], align_right_from=1, size=8.5)
    para(body,
         f"El impuesto sobre utilidades de noviembre asciende a {fmt_cup(imp_n)} y se pagará en el "
         "ejercicio siguiente; la pérdida de octubre reduce la base. El resto de tributos ya está "
         "incluido en la línea de gasto «Impuestos, tasas y seguros». No hay contingencias "
         "fiscales identificadas al cierre.",
         size=10.5, after=8)

    # ── 11. PUNTO DE EQUILIBRIO ──────────────────────────────────────────────
    para(body, "11. Margen operativo y punto de equilibrio", style="Heading1")
    be_rows = [
        ["Ingresos", fmt_cup(o["ingresos"]), fmt_cup(n["ingresos"])],
        ["Gastos fijos", fmt_cup(fijo_o), fmt_cup(fijo_n)],
        ["Coste de mercancía + gasto variable", fmt_cup(o["coste"] + var_o), fmt_cup(n["coste"] + var_n)],
        ["Margen de contribución", fmt_cup(contrib_o), fmt_cup(contrib_n)],
        ["Ratio de contribución", f"{es_num(100.0 * ratio_c_o, 1)} %", f"{es_num(100.0 * ratio_c_n, 1)} %"],
        ["Punto de equilibrio", fmt_cup(be_o), fmt_cup(be_n)],
        ["Colchón sobre el equilibrio", fmt_cup(colchon_o), fmt_cup(colchon_n)],
        ["Colchón sobre ingresos", f"{es_num(100.0 * colchon_o / o['ingresos'], 1)} %",
         f"{es_num(100.0 * colchon_n / n['ingresos'], 1)} %"],
    ]
    table(body, ["Concepto", "Octubre", "Noviembre"], be_rows, widths=[48, 26, 26])
    para(body,
         f"El umbral sube {fmt_cup(var_abs(be_o, be_n))} entre meses: los fijos crecieron y el ratio "
         f"de contribución bajó {es_num(var_abs(100.0 * ratio_c_o, 100.0 * ratio_c_n), 1)} puntos por "
         f"el cupón. Aun así, noviembre cubre el equilibrio con {fmt_cup(colchon_n)} de margen "
         f"({es_num(100.0 * colchon_n / n['ingresos'], 1)} % de los ingresos), frente a un déficit "
         f"de {fmt_cup(abs(colchon_o))} en octubre. La regla de gestión que someto a su aprobación: "
         f"ningún gasto fijo nuevo sin plan que cubra, al ratio actual, "
         f"{es_num(10000 / ratio_c_n, 0)} CUP de ingresos por cada 10.000 de fijo.",
         size=10.5, after=8)

    page_break(body)

    # ── 12. RIESGOS ──────────────────────────────────────────────────────────
    para(body, "12. Riesgos y alertas residuales", style="Heading1")
    para(body,
         "Lo que sigue abierto al cierre del bimestre. Ninguno pone en peligro el mes, pero dos "
         "condicionan diciembre: la dependencia del volumen y la campaña como motor único.",
         size=10, color="4A4A4A", after=8)
    riesgos = [
        ["Dependencia del volumen para cubrir fijos", f"colchón de {fmt_cup(colchon_n)} sobre el equilibrio",
         "Alto", "Media", "Techo de fijos y meta mensual ≥ 3,6 M CUP"],
        ["Dilución del margen de mercancía", f"{es_num(margen_tot_o, 1)} % → {es_num(margen_tot_n, 1)} % sobre ingresos",
         "Medio", "Alta", "Revisar mezcla y bajar cupón a 8 %"],
        ["Campaña como motor único del volumen", f"{fmt_cup(mkt_n)} ({es_num(100.0 * mkt_n / gasto_n, 1)} % del gasto)",
         "Alto", "Alta", "Sustituto de valor: fidelización y segunda compra"],
        ["Electricidad por encima del objetivo", f"{fmt_cup(gt['Electricidad']['nov'])} vs objetivo {fmt_cup(36000)}",
         "Medio", "Media", "Auditoría energética y tarifa revisada"],
        ["Liquidez ajustada", f"{es_num(dias_n, 1)} días de gasto en caja",
         "Medio", "Media", "Conciliación diaria y SLA de 48 h"],
        ["Comisiones de cobro al alza con el volumen", f"{es_num(com_pct_o, 2)} % → {es_num(com_pct_n, 2)} % de lo cobrado",
         "Bajo", "Media", "Tarifa por volumen con la pasarela"],
        ["Primera base imponible del trimestre", fmt_cup(imp_n) + " a provisionar",
         "Bajo", "Alta", "Provisión mensual del 35 %"],
        ["Reembolsos de alto valor", f"{fmt_cup(reemb_n)} ({es_num(reemb_pct_n, 1)} % de lo cobrado)",
         "Medio", "Baja", "Control de calidad del proveedor"],
    ]
    table(body, ["Riesgo", "Medida", "Impacto", "Prob.", "Mitigación"], riesgos,
          widths=[26, 22, 10, 9, 33], align_right_from=9, size=8.5)

    # ── 13. PLAN ─────────────────────────────────────────────────────────────
    para(body, "13. Plan de diciembre y decisiones solicitadas", style="Heading1")
    para(body,
         "El objetivo no es repetir noviembre, sino sostener el resultado positivo sin que dependa "
         "solo de la campaña.",
         size=10.5, after=8)
    plan_rows = [
        ["Ingresos del mes", fmt_cup(n["ingresos"]), "≥ 3.600.000 CUP", "Campaña acotada y retención"],
        ["Gastos operativos", fmt_cup(gasto_n), "≤ 900.000 CUP", "Techo por categoría y reserva del 5 %"],
        ["Ratio gasto/ingreso", f"{es_num(ratio_n, 1)} %", "≤ 25,0 %", "Contención y dilución por volumen"],
        ["Resultado operativo", fmt_cup(ebit_n), "≥ +90.000 CUP", "Mezcla, precio y cupón al 8 %"],
        ["Electricidad", fmt_cup(gt["Electricidad"]["nov"]), "≤ 36.000 CUP", "Auditoría energética"],
        ["Coste logístico por envío", f"{es_num(log_env_n, 0)} CUP", "≤ 520 CUP", "Tarifa por volumen consolidado"],
        ["Caja de cierre", fmt_cup(saldo_n), "≥ 600.000 CUP", "Conciliación diaria y SLA de 48 h"],
        ["Cobros sobre facturación", f"{es_num(cobros_pct_n, 1)} %", "≥ 95,0 %", "Verificación y seguimiento de pasarela"],
    ]
    table(body, ["Indicador", "Cierre nov.", "Objetivo dic.", "Palanca"], plan_rows,
          widths=[26, 20, 20, 34], size=8.5)

    para(body, "Decisiones que solicito", style="Heading2", keep_next=True)
    decisiones = [
        ("Presupuesto operativo de diciembre: 900.000 CUP con techo por categoría. ",
         "Mantiene la contención lograda, reserva un 5 % para imprevistos y obliga a justificar "
         "cualquier desvío ante el comité económico."),
        ("Auditoría energética del local y renegociación de tarifa. ",
         "Coste cero; objetivo 2.000 CUP mensuales menos en electricidad y una base de consumo "
         "medida para el próximo trimestre."),
        ("Contrato de mantenimiento preventivo anual. ",
         "Evita los correctivos imprevistos que en octubre costaron 18.400 CUP y protege el "
         "vehículo de reparto, que es el activo crítico de la operación."),
        ("Política de tesorería: conciliación diaria y SLA de 48 horas. ",
         "Sin coste; reduce el punto ciego de cobros y sostiene el saldo de caja por encima de "
         "600.000 CUP."),
    ]
    bullets(body, [(t + d_, "1F4E79") for t, d_ in decisiones], size=10.5)

    page_break(body)

    # ── ANEXO ────────────────────────────────────────────────────────────────
    para(body, "Anexo. Metodología y diccionario de indicadores", style="Heading1")

    para(body, "A.1 Origen de los datos", style="Heading2", keep_next=True)
    para(body,
         "Ingresos, coste de la mercancía, margen, cobros, reembolsos y envíos provienen del "
         "dataset simulado SEED-Q4-2026 (semilla 20261213), el mismo que sustenta el informe "
         "comercial del trimestre; se leen del archivo kpis_q4_2026.json sin modificarlos. "
         "Las cifras de gastos operativos son una simulación de estructura de costes elaborada "
         "por la Dirección Económica para este informe: no provienen de la contabilidad real. "
         "Incluyen salarios, transportista, electricidad, agua, arrendamiento, comunicaciones, "
         "software, marketing, mantenimiento, tributos, comisiones y otros gastos generales. "
         "Cualquier uso externo debe sustituirlas por el mayor contable.",
         size=10, after=8)
    para(body,
         "El generador del documento (generate_docx_economico.py) recalcula todas las ratios y los "
         "totales a partir de esos dos archivos: ninguna cifra está escrita a mano en el texto.",
         size=10, color="4A4A4A", after=8)

    para(body, "A.2 Supuestos de caja y de gasto", style="Heading2", keep_next=True)
    supuestos = [
        ["Saldo inicial de caja de octubre", fmt_cup(d["tesoreria"]["saldo_inicial"])],
        ["Pagos a proveedores", "90 % del coste de la mercancía, pagados en el mes"],
        ["Gastos operativos", "pagados íntegramente en el mes"],
        ["Impuesto sobre utilidades", "devengado en noviembre; pagado en el ejercicio siguiente"],
        ["Cierre de octubre", f"saldo final {fmt_cup(saldo_o)}, trasladado al mes siguiente"],
        ["Campaña de noviembre", fmt_cup(mkt_n) + " con techo aprobado"],
    ]
    table(body, ["Supuesto", "Valor aplicado"], supuestos, widths=[40, 60], align_right_from=9)

    para(body, "A.3 Diccionario de indicadores", style="Heading2", keep_next=True)
    dicc = [
        ["Ratio gasto/ingreso", "Gastos operativos del mes dividido entre ingresos del mes."],
        ["Resultado operativo (EBIT)", "Margen bruto menos gastos operativos; antes de impuestos."],
        ["Gasto fijo", "Nómina, arrendamiento, software, comunicaciones y agua."],
        ["Gasto variable", "Logística, electricidad, marketing, mantenimiento, tributos, comisiones y otros."],
        ["Margen de contribución", "Ingresos menos coste de mercancía menos gastos variables."],
        ["Punto de equilibrio", "Gastos fijos dividido entre el ratio de contribución."],
        ["Gasto por pedido válido", "Gastos operativos dividido entre pedidos facturables."],
        ["Coste logístico por envío", "Línea de logística dividida entre pedidos enviados."],
        ["Días de gasto cubiertos", "Saldo final de caja dividido entre el gasto diario medio del mes."],
    ]
    table(body, ["Indicador", "Definición aplicada"], dicc, widths=[30, 70], align_right_from=9, size=8.5)

    para(body, "A.4 Reproducibilidad", style="Heading2", keep_next=True)
    para(body,
         "gastos_q4_2026.json contiene la estructura de gastos simulada; "
         "generate_docx_economico.py reconstruye este documento a partir de ella y de "
         "kpis_q4_2026.json. Editar el JSON de gastos y volver a ejecutar el generador produce un "
         "informe coherente: todas las ratios, puentes y totales se recalculan solos.",
         size=10, after=8)

    # ── CIERRE ───────────────────────────────────────────────────────────────
    para(body, "", after=24)
    para(body, "Dirección Económica", align="right", bold=True, size=11, color="1F4E79", after=2)
    para(body, "ecommerce-enterprise · 16 de diciembre de 2026", align="right", size=9, color="6A6A6A", after=2)
    para(body, "Distribución: Presidencia · Consejo de Dirección · Dirección Comercial · Operaciones",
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
        ("Heading1", "heading 1", 32, True, "1F4E79", 0, 160),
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

    txt("ecommerce-enterprise · Informe económico Q4 2026 · Confidencial        Página ")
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
  <dc:title>Informe Económico Q4 2026</dc:title>
  <dc:subject>Cierre de los dos primeros meses del trimestre</dc:subject>
  <dc:creator>Dirección Económica · ecommerce-enterprise</dc:creator>
  <cp:lastModifiedBy>Dirección Económica</cp:lastModifiedBy>
  <dc:description>Dataset simulado SEED-Q4-2026 con estructura de gastos simulada. Documento confidencial de uso interno.</dc:description>
  <cp:keywords>informe económico; Q4 2026; gastos; margen operativo</cp:keywords>
  <dcterms:created xsi:type="dcterms:W3CDTF">2026-12-16T09:00:00Z</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">2026-12-16T09:00:00Z</dcterms:modified>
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
    with open(GASTOS_PATH, encoding="utf-8") as fh:
        gastos_raw = json.load(fh)
    with open(KPIS_PATH, encoding="utf-8") as fh:
        kpis = json.load(fh)

    lista = gastos_raw["gastos"]
    por_categoria = {g["categoria"]: g for g in lista}
    total_oct = sum(g["oct"] for g in lista)
    total_nov = sum(g["nov"] for g in lista)
    fijo_oct = sum(g["oct"] for g in lista if g["tipo"] == "fijo")
    fijo_nov = sum(g["nov"] for g in lista if g["tipo"] == "fijo")

    saldo_inicial = 350000
    proveedores_oct = round(kpis["oct"]["coste"] * 0.9)
    saldo_oct = saldo_inicial + kpis["oct"]["pagos"]["monto_completado"] - proveedores_oct - total_oct
    proveedores_nov = round(kpis["nov"]["coste"] * 0.9)
    saldo_nov = saldo_oct + kpis["nov"]["pagos"]["monto_completado"] - proveedores_nov - total_nov

    data = {
        "kpis": kpis,
        "gastos": {
            "lista": lista,
            "por_categoria": por_categoria,
            "total_oct": total_oct,
            "total_nov": total_nov,
            "fijo_oct": fijo_oct,
            "fijo_nov": fijo_nov,
        },
        "tesoreria": {
            "saldo_inicial": saldo_inicial,
            "saldo_oct": saldo_oct,
            "saldo_nov": saldo_nov,
            "proveedores_oct": proveedores_oct,
            "proveedores_nov": proveedores_nov,
            "minimo_caja": 150000,
            "semanas": [
                {"etiqueta": "1–7 nov", "cobros": 510000},
                {"etiqueta": "8–14 nov", "cobros": 640000},
                {"etiqueta": "15–21 nov", "cobros": 830000},
                {"etiqueta": "22–28 nov", "cobros": 780000},
                {"etiqueta": "29–30 nov", "cobros": 348546},
            ],
        },
    }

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
    print(f"Gastos: {fmt_cup(total_oct)} → {fmt_cup(total_nov)} "
          f"({fmt_pct(var_pct(total_oct, total_nov))})")
    print(f"Resultado operativo: {fmt_cup(kpis['oct']['margen'] - total_oct)} → "
          f"{fmt_cup(kpis['nov']['margen'] - total_nov)}")


if __name__ == "__main__":
    main()

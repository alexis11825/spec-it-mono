#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Generador determinista del dataset simulado SEED-Q4-2026.

Universo simulado del ecommerce-enterprise (CUP, EnZona, Transfermóvil) para el
informe comercial del Q4 2026:

  - octubre 2026  -> primer mes del trimestre, indicadores flojos
  - noviembre 2026-> segundo mes, recuperación por gestión de la Dirección Comercial

Además genera 2026-01..2026-09 como histórico de referencia (contexto, cohortes
y cálculo real de clientes reactivados).

Salidas (en la misma carpeta):
  02_seed.sql              -> INSERTs listos para psql
  csv/*.csv                -> mismas tablas en CSV
  kpis_q4_2026.json        -> KPIs calculados (entrada del .docx)
  resumen_dataset.md       -> resumen legible del dataset

Sin dependencias externas: solo la librería estándar. Semilla fija => mismo
resultado en cada ejecución.
"""

from __future__ import annotations

import calendar
import csv
import datetime as dt
import hashlib
import json
import os
import random
from collections import defaultdict

SEMILLA = 20261213
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
CSV_DIR = os.path.join(BASE_DIR, "csv")
SQL_OUT = os.path.join(BASE_DIR, "02_seed.sql")
KPIS_OUT = os.path.join(BASE_DIR, "kpis_q4_2026.json")
RESUMEN_OUT = os.path.join(BASE_DIR, "resumen_dataset.md")

R = random.Random(SEMILLA)
HOY = dt.datetime(2026, 12, 1, 9, 0, 0)  # fecha de cierre del informe

# ─────────────────────────────────────────────────────────────────────────────
# 1. Catálogo
# ─────────────────────────────────────────────────────────────────────────────
# (codigo, nombre, categoria, precio, costo, peso_oct, peso_nov, stock_final, stock_min, etiqueta)
CATALOGO = [
    ("LT-14-I5", "Laptop 14\" Core i5 8GB/512GB", "Computación", 38500, 29600, 2.2, 2.4, 14, 4, "top"),
    ("LT-156-R5", "Laptop 15.6\" Ryzen 5 16GB/512GB", "Computación", 42000, 32300, 1.2, 1.4, 6, 3, None),
    ("MP-N100", "Mini PC N100 8GB/256GB", "Computación", 24800, 19300, 1.6, 1.7, 11, 4, None),
    ("MON-24", "Monitor 24\" FHD IPS", "Computación", 13900, 10600, 2.8, 2.6, 23, 6, None),
    ("MON-27", "Monitor 27\" QHD", "Computación", 19600, 15100, 1.1, 1.3, 8, 4, None),
    ("TEC-M87", "Teclado mecánico 87 teclas", "Accesorios", 4250, 2600, 4.0, 5.2, 62, 12, None),
    ("TEC-WL", "Teclado inalámbrico compacto", "Accesorios", 2180, 1330, 4.6, 6.0, 118, 20, "oferta"),
    ("MOU-WL", "Mouse inalámbrico ergonómico", "Accesorios", 1450, 890, 6.4, 8.4, 210, 30, "top"),
    ("COMBO-KM", "Combo teclado + mouse", "Accesorios", 2890, 1790, 3.8, 5.0, 74, 15, "oferta"),
    ("AUD-ANC", "Auriculares con cancelación de ruido", "Accesorios", 6750, 4150, 2.6, 3.6, 41, 10, "nuevo"),
    ("WEB-FHD", "Webcam Full HD 1080p", "Accesorios", 3600, 2230, 2.0, 2.8, 33, 8, None),
    ("HUB-7", "Hub USB-C 7 en 1", "Accesorios", 2450, 1510, 2.4, 3.4, 58, 12, None),
    ("SSD-512", "SSD NVMe 512GB", "Almacenamiento", 5400, 3350, 3.2, 3.8, 47, 10, None),
    ("SSD-1T", "SSD NVMe 1TB", "Almacenamiento", 8900, 5580, 1.8, 2.0, 12, 12, None),
    ("HDD-2T", "Disco duro externo 2TB", "Almacenamiento", 9750, 6100, 1.4, 1.6, 19, 6, None),
    ("USB-128", "Memoria USB 128GB", "Almacenamiento", 1180, 720, 5.2, 7.0, 260, 40, "oferta"),
    ("SD-256", "Tarjeta microSD 256GB", "Almacenamiento", 1650, 1010, 4.4, 5.6, 145, 25, None),
    ("RTR-AX", "Router Wi-Fi 6 AX1800", "Redes", 11200, 6950, 1.6, 1.9, 17, 6, None),
    ("REP-MESH", "Repetidor Wi-Fi malla", "Redes", 6300, 3900, 1.9, 2.3, 26, 8, None),
    ("SW-8", "Switch 8 puertos gigabit", "Redes", 4800, 2970, 1.2, 1.5, 15, 5, None),
    ("HDMI-2M", "Cable HDMI 2.1 (2 m)", "Accesorios", 950, 570, 4.8, 6.2, 320, 40, None),
    ("SILLA-E", "Silla ergonómica de oficina", "Oficina", 22400, 14300, 1.4, 1.6, 9, 4, None),
    ("ESC-120", "Escritorio ajustable 120 cm", "Oficina", 27900, 18400, 0.8, 0.9, 5, 2, None),
    ("LAMP-LED", "Lámpara LED de escritorio", "Oficina", 2650, 1640, 2.6, 3.4, 44, 10, None),
    ("SOP-LAP", "Soporte para laptop", "Oficina", 1980, 1210, 2.8, 3.6, 71, 12, None),
    ("UPS-1000", "UPS 1000VA", "Energía", 15400, 9600, 1.1, 1.3, 13, 4, None),
    ("REG-6", "Regleta con protección 6 tomas", "Energía", 1890, 1150, 3.4, 4.4, 88, 15, None),
    ("BAT-20K", "Batería portátil 20 000 mAh", "Energía", 3750, 2310, 2.2, 3.0, 54, 12, "nuevo"),
]

CATEGORIAS = ["Computación", "Accesorios", "Almacenamiento", "Redes", "Oficina", "Energía"]

PRODUCTOS = []
for idx, (codigo, nombre, cat, precio, costo, w_oct, w_nov, stock_fin, stock_min, etiqueta) in enumerate(CATALOGO, start=1):
    PRODUCTOS.append(
        dict(
            id=idx,
            codigo=codigo,
            nombre=nombre,
            categoria=cat,
            precio=precio,
            costo=costo,
            w_oct=w_oct,
            w_nov=w_nov,
            stock=stock_fin,
            stock_min=stock_min,
            etiqueta=etiqueta,
        )
    )
PROD_BY_ID = {p["id"]: p for p in PRODUCTOS}

# ─────────────────────────────────────────────────────────────────────────────
# 2. Geografía y logística
# ─────────────────────────────────────────────────────────────────────────────
PROVINCIAS = [
    ("La Habana", 34, "Occidente"),
    ("Matanzas", 11, "Occidente"),
    ("Villa Clara", 12, "Centro"),
    ("Camagüey", 9, "Centro"),
    ("Holguín", 9, "Oriente"),
    ("Santiago de Cuba", 10, "Oriente"),
    ("Pinar del Río", 4, "Occidente"),
    ("Cienfuegos", 4, "Centro"),
    ("Sancti Spíritus", 3, "Centro"),
    ("Isla de la Juventud", 4, "Isla de la Juventud"),
]
MUNICIPIOS = {
    "La Habana": ["Plaza de la Revolución", "Centro Habana", "Diez de Octubre", "Boyeros", "Habana del Este"],
    "Matanzas": ["Matanzas", "Cárdenas", "Colón"],
    "Villa Clara": ["Santa Clara", "Sagua la Grande", "Remedios"],
    "Camagüey": ["Camagüey", "Florida", "Nuevitas"],
    "Holguín": ["Holguín", "Banes", "Mayarí"],
    "Santiago de Cuba": ["Santiago de Cuba", "Palma Soriano", "Contramaestre"],
    "Pinar del Río": ["Pinar del Río", "Consolación del Sur"],
    "Cienfuegos": ["Cienfuegos", "Cruces"],
    "Sancti Spíritus": ["Sancti Spíritus", "Trinidad"],
    "Isla de la Juventud": ["Nueva Gerona", "Santa Fe"],
}
ZONAS = {
    "Occidente": dict(id=1, tarifa=650, gratis_desde=12000, provincias=["La Habana", "Artemisa", "Mayabeque", "Matanzas", "Pinar del Río"]),
    "Centro": dict(id=2, tarifa=950, gratis_desde=15000, provincias=["Villa Clara", "Cienfuegos", "Sancti Spíritus", "Ciego de Ávila", "Camagüey"]),
    "Oriente": dict(id=3, tarifa=1250, gratis_desde=18000, provincias=["Las Tunas", "Holguín", "Granma", "Santiago de Cuba", "Guantánamo"]),
    "Isla de la Juventud": dict(id=4, tarifa=1450, gratis_desde=None, provincias=["Isla de la Juventud"]),
}
LOCALIDADES = [
    ("Isla de la Juventud", "Nueva Gerona", "Nueva Gerona", 1450.00),
    ("Isla de la Juventud", "Nueva Gerona", "Santa Fe", 1550.00),
    ("Isla de la Juventud", "Nueva Gerona", "La Fe", 1650.00),
    ("La Habana", "Boyeros", "Santiago de las Vegas", 700.00),
    ("Matanzas", "Cárdenas", "Varadero", 780.00),
    ("Villa Clara", "Santa Clara", "Camajuaní", 1000.00),
]
PICKUPS = [
    (1, "Punto de recogida Vedado", "Calle 23 esq. 12, Vedado", "Plaza de la Revolución", "La Habana", "Lun–Sáb 9:00–17:00", "+53 7830 1122"),
    (2, "Punto de recogida Santa Clara", "Calle Independencia 45", "Santa Clara", "Villa Clara", "Lun–Vie 9:00–16:00", "+53 4228 3344"),
    (3, "Punto de recogida Santiago", "Av. de las Américas 210", "Santiago de Cuba", "Santiago de Cuba", "Lun–Sáb 8:30–16:30", "+53 2264 5566"),
]

# ─────────────────────────────────────────────────────────────────────────────
# 3. Personas
# ─────────────────────────────────────────────────────────────────────────────
NOMBRES = [
    "Ana", "Luis", "María", "Carlos", "Yanet", "Jorge", "Dayana", "Osmany", "Lisandra", "Rafael",
    "Mayelín", "Ernesto", "Claudia", "Yoel", "Ileana", "Michel", "Yusmila", "Alejandro", "Tamara", "Reinier",
    "Odalis", "Darién", "Beatriz", "Yasser", "Mabel", "Grethel", "Omar", "Ariadna", "Frank", "Noemí",
    "Evelyn", "Ramón", "Yisel", "Damián", "Kenia", "Wilfredo", "Aylín", "Leandro", "Zulema", "Javier",
    "Lianet", "Osvaldo", "Mariela", "Yordan", "Sandra", "Yoandy", "Teresa", "Alain", "Danay", "Rogelio",
    "Idalmis", "Efraín", "Yaimara", "Aníbal", "Gretel", "Julio", "Mercedes", "Félix", "Rosario", "Eliécer",
]
APELLIDOS = [
    "Pérez", "Rodríguez", "González", "Hernández", "García", "Martínez", "Sánchez", "Díaz", "Fernández", "López",
    "Ramírez", "Torres", "Vázquez", "Mendoza", "Castillo", "Suárez", "Álvarez", "Reyes", "Moreno", "Cabrera",
    "Domínguez", "Guerra", "Santos", "Molina", "Valdés", "Iglesias", "Aguilar", "Núñez", "Peña", "Rojas",
    "Miranda", "Sosa", "Pacheco", "Rivero", "Brito", "Ferrer", "Ledesma", "Salazar", "Cordero", "Zamora",
]
DOMINIOS = ["nauta.cu", "gmail.com", "yahoo.es", "correo.cu", "gmail.com", "nauta.cu", "outlook.com"]

USERS = []      # dicts
PRODUCTS_ROWS = []
ORDERS = []
ITEMS = []
PAYMENTS = []
STATUS_HIST = []
FUNNEL = []
RESERVAS = []
STATIC_QR = []
COUPON_USAGES = []
USAGE_BY_COUPON = defaultdict(int)

_user_states = {}   # uid -> dict(first_valid, last_valid, valid_orders, orders, has_orders)


def _slug(txt: str) -> str:
    tabla = str.maketrans("áéíóúÁÉÍÓÚñÑüÜ", "aeiouAEIOUnn uu".replace(" ", ""))
    base = txt.translate(tabla).lower()
    return "".join(c for c in base if c.isalnum())


def _hash_password(seed_txt: str) -> str:
    digest = hashlib.sha256(seed_txt.encode()).digest()
    import base64
    return "$2b$10$" + base64.b64encode(digest).decode()[:53]


def _ts(d: dt.datetime) -> str:
    return d.strftime("%Y-%m-%d %H:%M:%S")


def _money(v: float) -> float:
    return round(float(v) + 1e-9, 2)


def crear_usuario(rol: str, nombre: str, apellido: str, creado: dt.datetime, provincia: str | None = None, segmento: str = "nuevo"):
    uid = len(USERS) + 1
    provincia = provincia or _elegir_provincia()
    municipio = R.choice(MUNICIPIOS[provincia])
    email_local = f"{_slug(nombre)}.{_slug(apellido)}"
    email = f"{email_local}{uid}@{R.choice(DOMINIOS)}"
    telefono = f"+53 5{R.randint(1000000, 9999999)}"
    direccion = {
        "provincia": provincia,
        "municipio": municipio,
        "direccion": f"Calle {R.randint(1, 240)} # {R.randint(100, 9900)}, apto {R.randint(1, 24)}",
        "telefono": telefono,
        "principal": True,
    }
    u = dict(
        id=uid,
        nombre=nombre,
        apellido=apellido,
        telefono=telefono,
        direcciones=json.dumps([direccion], ensure_ascii=False),
        email=email,
        password_hash=_hash_password(email),
        rol=rol,
        activo=True,
        email_verificado=(rol != "usuario") or R.random() < 0.87,
        created_at=creado,
        segmento=segmento,
        notas=None,
        provincia=provincia,
    )
    USERS.append(u)
    _user_states[uid] = dict(first_valid=None, last_valid=None, valid_orders=0, orders=0)
    return u


def _elegir_provincia(pesos=None) -> str:
    if pesos:
        return R.choices([p for p, _, _ in pesos], weights=[w for _, w, _ in pesos], k=1)[0]
    return R.choices([p for p, w, _ in PROVINCIAS], weights=[w for _, w, _ in PROVINCIAS], k=1)[0]


# ─────────────────────────────────────────────────────────────────────────────
# 4. Parámetros mensuales
# ─────────────────────────────────────────────────────────────────────────────
# total = cancelled + refunded + confirmed + paid + shipped + delivered
MESES = [
    dict(mes="2026-01", total=96,  distintos=68,  nuevos=22, cancelled=21, refunded=4, confirmed=5, paid=2, shipped=4, delivered=60),
    dict(mes="2026-02", total=104, distintos=72,  nuevos=20, cancelled=22, refunded=4, confirmed=5, paid=3, shipped=4, delivered=66),
    dict(mes="2026-03", total=118, distintos=78,  nuevos=22, cancelled=25, refunded=5, confirmed=5, paid=3, shipped=5, delivered=75),
    dict(mes="2026-04", total=126, distintos=82,  nuevos=21, cancelled=27, refunded=5, confirmed=6, paid=3, shipped=5, delivered=80),
    dict(mes="2026-05", total=138, distintos=88,  nuevos=24, cancelled=30, refunded=6, confirmed=6, paid=4, shipped=5, delivered=87),
    dict(mes="2026-06", total=152, distintos=95,  nuevos=26, cancelled=33, refunded=6, confirmed=7, paid=4, shipped=6, delivered=96),
    dict(mes="2026-07", total=161, distintos=99,  nuevos=25, cancelled=35, refunded=6, confirmed=7, paid=4, shipped=6, delivered=103),
    dict(mes="2026-08", total=132, distintos=96,  nuevos=24, cancelled=33, refunded=6, confirmed=7, paid=3, shipped=6, delivered=77),
    dict(mes="2026-09", total=158, distintos=112, nuevos=28, cancelled=36, refunded=7, confirmed=8, paid=4, shipped=7, delivered=96),
    dict(mes="2026-10", total=214, distintos=152, nuevos=41, rec_share=0.62, u_por_pedido=1.85, cancelled=56, refunded=11, confirmed=22, paid=9, shipped=16, delivered=100),
    dict(mes="2026-11", total=268, distintos=174, nuevos=63, rec_share=0.45, u_por_pedido=2.00, cancelled=32, refunded=10, confirmed=18, paid=14, shipped=22, delivered=172),
]

MOTIVOS_CANCEL = {
    "2026-10": dict(pago_fallido=27, sin_stock=7, desistimiento=15, duplicado=7),
    "2026-11": dict(pago_fallido=14, sin_stock=0, desistimiento=12, duplicado=6),
}
MOTIVO_TEXTO = {
    "pago_fallido": "Pago rechazado por la pasarela EnZona (error 4082). El cliente no reintentó.",
    "sin_stock": "Sin disponibilidad en almacén al confirmar el pedido. Venta perdida.",
    "desistimiento": "El cliente abandonó el proceso de pago y no respondió al recordatorio.",
    "duplicado": "Pedido duplicado por doble confirmación en el checkout.",
}

METODOS_OCT = [("enzona_wallet", 45), ("enzona_qr", 27), ("enzona_qr_statico", 20), ("transfermovil", 8)]
METODOS_NOV = [("enzona_wallet", 41), ("enzona_qr", 29), ("enzona_qr_statico", 21), ("transfermovil", 9)]

PAYMENT_ATTEMPTS = {}   # mes -> dict por método (para los KPIs de pagos)

# ─────────────────────────────────────────────────────────────────────────────
# 5. Utilidades de calendario
# ─────────────────────────────────────────────────────────────────────────────
def _inicio_mes(mes: str) -> dt.datetime:
    y, m = map(int, mes.split("-"))
    return dt.datetime(y, m, 1)


def _dias_mes(mes: str) -> int:
    y, m = map(int, mes.split("-"))
    return calendar.monthrange(y, m)[1]


def _fecha_pedido(mes: str) -> dt.datetime:
    """Fecha/hora de creación con patrón semanal y pico de campaña en noviembre."""
    inicio = _inicio_mes(mes)
    dias = _dias_mes(mes)
    pesos = []
    for d in range(1, dias + 1):
        fecha = inicio.replace(day=d)
        wd = fecha.weekday()
        peso = 1.0 if wd < 5 else 0.45           # lun-vie más tráfico
        peso *= 1.0 + 0.10 * ((d // 7) % 3)      # ligera tendencia intrames
        pesos.append(peso)
    # pico comercial 20-30 nov (campaña de la Dirección Comercial)
    if mes == "2026-11":
        desde = min(20, dias)
        for d in range(desde, dias + 1):
            pesos[d - 1] *= 2.6
    if mes == "2026-10":
        for d in range(8, 15):                    # semana valle de octubre
            pesos[d - 1] *= 0.6
    dia = R.choices(list(range(1, dias + 1)), weights=pesos, k=1)[0]
    hora = R.choices(range(8, 21), weights=[1, 2, 3, 4, 5, 6, 7, 8, 7, 6, 5, 3, 2], k=1)[0]
    return inicio.replace(day=dia, hour=hora, minute=R.randint(0, 59), second=R.randint(0, 59))


def _elegir_metodo(mes: str) -> str:
    tabla = METODOS_NOV if mes == "2026-11" else METODOS_OCT
    return R.choices([m for m, _ in tabla], weights=[w for _, w in tabla], k=1)[0]


# ─────────────────────────────────────────────────────────────────────────────
# 6. Construcción de pedidos
# ─────────────────────────────────────────────────────────────────────────────
def _lineas(mes: str):
    """Cesta aleatoria (solo para pedidos cancelados, que no entran en KPIs)."""
    pesos = [p["w_nov"] if mes == "2026-11" else p["w_oct"] for p in PRODUCTOS]
    n = R.choices([1, 2, 3], weights=[60, 30, 10], k=1)[0]
    salida, vistos = [], set()
    for p in R.choices(PRODUCTOS, weights=pesos, k=n):
        if p["id"] in vistos:
            continue
        vistos.add(p["id"])
        salida.append((p, 1 if p["precio"] > 2500 else R.choice([1, 1, 2])))
    return salida


SHARES_BASE = {"Computación": 14, "Accesorios": 42, "Almacenamiento": 22,
               "Oficina": 8, "Redes": 6, "Energía": 8}
SHARES_NOV = {"Computación": 13, "Accesorios": 45, "Almacenamiento": 21,
              "Oficina": 9, "Redes": 5, "Energía": 7}


def _mayor_resto(pesos: dict[str, float], total: int) -> dict[str, int]:
    """Reparte `total` unidades de forma proporcional a `pesos`, sin sesgo."""
    suma = sum(pesos.values())
    raw = {k: total * v / suma for k, v in pesos.items()}
    base = {k: int(v) for k, v in raw.items()}
    falta = total - sum(base.values())
    for k in sorted(raw, key=lambda k: -(raw[k] - base[k]))[:falta]:
        base[k] += 1
    return base


def plan_cestas(mes: str, n_validos: int, u_por_pedido: float) -> list:
    """
    Plan mensual de unidades: fija categorías y productos, y reparte esas
    unidades en `n_validos` cestas de 1 a 4 líneas. Elimina la varianza
    aleatoria del ticket entre meses (comparación MoM limpia).
    """
    shares = SHARES_NOV if mes == "2026-11" else SHARES_BASE
    total_u = int(round(n_validos * u_por_pedido))
    unidades_cat = _mayor_resto({c: float(v) for c, v in shares.items()}, total_u)

    unidades: list[int] = []
    for cat, n_cat in unidades_cat.items():
        prods = [p for p in PRODUCTOS if p["categoria"] == cat]
        pesos = {}
        for p in prods:
            w = p["w_nov"] if mes == "2026-11" else p["w_oct"]
            if mes == "2026-11" and p["codigo"] == "COMBO-KM":
                w *= 1.3
            pesos[str(p["id"])] = w
        reparto = _mayor_resto(pesos, n_cat)
        for pid, k in reparto.items():
            unidades += [int(pid)] * k
    assert len(unidades) == total_u
    R.shuffle(unidades)

    # tallas de cesta (1..4) que suman total_u en n_validos cestas
    tallas = [1] * n_validos
    extra = total_u - n_validos
    while extra > 0:
        i = R.randrange(n_validos)
        if tallas[i] < 4:
            tallas[i] += 1
            extra -= 1

    cestas, pos = [], 0
    for t in tallas:
        trozo = unidades[pos:pos + t]
        pos += t
        agg: dict[int, int] = {}
        for pid in trozo:
            agg[pid] = agg.get(pid, 0) + 1
        cestas.append([(PROD_BY_ID[pid], q) for pid, q in agg.items()])
    R.shuffle(cestas)
    return cestas


def _envio(mes: str, provincia: str, subtotal: float):
    zona_nombre = next(z for p, _, z in PROVINCIAS if p == provincia)
    zona = ZONAS[zona_nombre]
    gratis = zona["gratis_desde"] is not None and subtotal >= zona["gratis_desde"]
    tarifa = 0.0 if gratis else float(zona["tarifa"])
    if mes == "2026-11" and not gratis:
        # campaña de envío: 5 % de los envíos a domicilio se bonifican a mano
        if R.random() < 0.05:
            gratis, tarifa = True, 0.0
    return tarifa, gratis, zona_nombre


def crear_mes(spec: dict):
    mes = spec["mes"]
    inicio = _inicio_mes(mes)
    # --- compradores del mes -------------------------------------------------
    R_ = spec["distintos"] - spec["nuevos"]
    recientes = [u for u in USERS if u["rol"] == "usuario" and _user_states[u["id"]]["last_valid"] is not None
                 and 0 <= (inicio - _user_states[u["id"]]["last_valid"]).days <= 75]
    dormidos = [u for u in USERS if u["rol"] == "usuario" and _user_states[u["id"]]["last_valid"] is not None
                and (inicio - _user_states[u["id"]]["last_valid"]).days > 90]
    sin_compras = [u for u in USERS if u["rol"] == "usuario" and _user_states[u["id"]]["orders"] == 0]

    R.shuffle(recientes)
    R.shuffle(dormidos)
    R.shuffle(sin_compras)

    compradores = []
    cuota_reciente = int(round(R_ * spec.get("rec_share", 0.60)))
    compradores += recientes[:cuota_reciente]
    falta = R_ - len(compradores)
    compradores += dormidos[:max(falta - 8, 0)]
    falta = R_ - len(compradores)
    compradores += sin_compras[:falta]
    falta = R_ - len(compradores)
    compradores += [u for u in recientes if u not in compradores][:falta]
    falta = R_ - len(compradores)
    compradores += [u for u in dormidos if u not in compradores][:falta]
    compradores = compradores[:R_]

    # --- clientes nuevos del mes --------------------------------------------
    for _ in range(spec["nuevos"]):
        p = _elegir_provincia()
        creado = inicio + dt.timedelta(days=R.randint(0, max(_dias_mes(mes) - 12, 1)),
                                       hours=R.randint(8, 20), minutes=R.randint(0, 59))
        u = crear_usuario("usuario", R.choice(NOMBRES), R.choice(APELLIDOS), creado, provincia=p, segmento="nuevo")
        compradores.append(u)

    # --- estado y motivo de cada pedido -------------------------------------
    estados = (["cancelled"] * spec["cancelled"] + ["refunded"] * spec["refunded"]
               + ["confirmed"] * spec["confirmed"] + ["paid"] * spec["paid"]
               + ["shipped"] * spec["shipped"] + ["delivered"] * spec["delivered"])
    R.shuffle(estados)
    motivos = MOTIVOS_CANCEL.get(mes)
    if motivos is None:
        n_canc = spec["cancelled"]
        pago = int(n_canc * 0.55)
        stock = int(n_canc * 0.20)
        desist = n_canc - pago - stock - max(int(n_canc * 0.10), 0)
        dup = n_canc - pago - stock - desist
        motivos = dict(pago_fallido=pago, sin_stock=stock, desistimiento=desist, duplicado=dup)
    cola_motivos = (["pago_fallido"] * motivos["pago_fallido"] + ["sin_stock"] * motivos["sin_stock"]
                    + ["desistimiento"] * motivos["desistimiento"] + ["duplicado"] * motivos["duplicado"])
    R.shuffle(cola_motivos)
    assert len(cola_motivos) == spec["cancelled"], (mes, len(cola_motivos), spec["cancelled"])

    # --- asignación de pedidos a compradores --------------------------------
    pedidos_por_usuario = {u["id"]: 1 for u in compradores}
    restantes = spec["total"] - len(compradores)
    for _ in range(restantes):
        u = R.choice(compradores)
        pedidos_por_usuario[u["id"]] += 1
    asignacion = []
    for uid, n in pedidos_por_usuario.items():
        asignacion += [uid] * n
    R.shuffle(asignacion)
    assert len(asignacion) == spec["total"]

    usados_cupon = defaultdict(int)
    cupones_nov = ["REGRESO10"] * 44 + ["BIENVENIDO10"] * 22 + ["ENVIOGRATIS"] * 12
    R.shuffle(cupones_nov)
    indice_cupon = 0

    entregados_sin_pago = {"2026-10": 5, "2026-11": 1}.get(mes, 0)
    pendientes_verif = {"2026-10": 9, "2026-11": 2}.get(mes, 0)
    marcados_sin_pago = 0
    marcados_verif = 0

    cestas = plan_cestas(mes, spec["total"] - spec["cancelled"], spec.get("u_por_pedido", 1.90))
    valid_pos = [pos for pos, st in enumerate(estados) if st != "cancelled"]
    cesta_de = {pos: c for pos, c in zip(valid_pos, cestas)}

    for pos in range(spec["total"]):
        uid = asignacion[pos]
        usuario = USERS[uid - 1]
        estado = estados[pos]
        fecha = _fecha_pedido(mes)
        # coherencia: el pedido nunca puede ser anterior al alta del cliente
        if fecha < usuario["created_at"]:
            fecha = usuario["created_at"] + dt.timedelta(hours=1, minutes=R.randint(0, 59))
            if fecha >= inicio + dt.timedelta(days=_dias_mes(mes)):
                fecha = inicio + dt.timedelta(days=_dias_mes(mes)) - dt.timedelta(hours=R.randint(1, 6))
        provincia = usuario["provincia"]
        metodo = _elegir_metodo(mes)
        tipo_envio = "punto_recogida" if R.random() < 0.09 else "domicilio"

        lineas = _lineas(mes) if estado == "cancelled" else cesta_de[pos]
        subtotal = _money(sum(p["precio"] * c for p, c in lineas))

        cupon = None
        if mes == "2026-11" and indice_cupon < len(cupones_nov):
            # los cupones se aplican solo a pedidos que llegan al pago
            if estado != "cancelled" or R.random() < 0.25:
                cupon = cupones_nov[indice_cupon]
                indice_cupon += 1
                usados_cupon[cupon] += 1

        desc_pct, desc_monto, envio_gratis_cupon = 0.0, 0.0, False
        if cupon in ("REGRESO10", "BIENVENIDO10"):
            desc_pct = 10.0
            desc_monto = _money(subtotal * 0.10)
        elif cupon == "ENVIOGRATIS":
            envio_gratis_cupon = True

        if tipo_envio == "punto_recogida":
            envio, gratis, zona_nombre = 0.0, True, next(z for p, _, z in PROVINCIAS if p == provincia)
            punto_id = PICKUPS[0][0] if provincia == "La Habana" else (
                PICKUPS[1][0] if provincia in ("Villa Clara", "Cienfuegos", "Sancti Spíritus", "Camagüey") else PICKUPS[2][0]
            )
            direccion = {"tipo_envio": "punto_recogida", "punto_recogida_id": punto_id,
                         "provincia": provincia, "municipio": R.choice(MUNICIPIOS[provincia])}
        else:
            punto_id = None
            envio, gratis, zona_nombre = _envio(mes, provincia, subtotal)
            if envio_gratis_cupon:
                gratis, envio = True, 0.0
            direccion = {"provincia": provincia, "municipio": R.choice(MUNICIPIOS[provincia]),
                         "direccion": f"Calle {R.randint(1, 240)} # {R.randint(100, 9900)}",
                         "telefono": usuario["telefono"], "principal": True}

        total = _money(subtotal - desc_monto + envio)

        order_id = len(ORDERS) + 1
        oid = order_id

        # --- motivo / notas / pago ------------------------------------------
        motivo = None
        if estado == "cancelled":
            motivo = cola_motivos.pop()
        pago_status = None
        if estado in ("confirmed", "paid", "shipped", "delivered"):
            pago_status = "completed"
        elif estado == "refunded":
            pago_status = "refunded"
        elif estado == "cancelled" and motivo in ("pago_fallido", "duplicado"):
            pago_status = "failed"
        if estado == "delivered" and marcados_sin_pago < entregados_sin_pago:
            if R.random() < 0.7:
                pago_status = None
                marcados_sin_pago += 1
        if (estado == "confirmed" and metodo in ("transfermovil", "enzona_qr_statico")
                and marcados_verif < pendientes_verif):
            pago_status = "pending_verification"
            marcados_verif += 1

        # --- logística --------------------------------------------------------
        shipped_at = delivered_at = None
        tracking = None
        carrier = None
        if estado in ("shipped", "delivered"):
            shipped_at = fecha + dt.timedelta(days=(R.randint(1, 2) if mes == "2026-11" else R.randint(1, 3)),
                                              hours=R.randint(1, 9))
            carrier = R.choice(["Correos de Cuba", "Agencia Envíos Cuba", "Mensajería Isla"])
            if estado == "delivered":
                plazo = R.randint(2, 5) if mes == "2026-11" else R.randint(2, 6)
                delivered_at = shipped_at + dt.timedelta(days=plazo, hours=R.randint(0, 8))
            if R.random() < (1.0 if mes in ("2026-11", "2026-12") else 0.64):
                tracking = f"EC-{mes[:4]}-{oid:06d}"

        notas = MOTIVO_TEXTO[motivo] if motivo else None
        ORDERS.append(dict(
            id=oid, user_id=uid, total=total, status=estado, direccion_envio=json.dumps(direccion, ensure_ascii=False),
            tipo_envio=tipo_envio, punto_recogida_id=punto_id, metodo_pago=metodo,
            tracking_number=tracking, carrier=carrier, shipping_cost=envio,
            shipped_at=shipped_at, delivered_at=delivered_at, notas=notas, coupon_code=cupon,
            discount_percent=desc_pct, discount_amount=desc_monto, free_shipping=gratis,
            subtotal=subtotal, created_at=fecha,
        ))

        for p, cant in lineas:
            ITEMS.append(dict(order_id=oid, product_id=p["id"], nombre=p["nombre"], price=p["precio"],
                              quantity=cant, created_at=fecha))

        # --- historial de estados (≈3 transiciones por pedido) ---------------
        t0 = fecha
        STATUS_HIST.append(dict(order_id=oid, from_status="draft", to_status="confirmed", user_id=uid,
                                user_name=None, timestamp=t0 + dt.timedelta(minutes=R.randint(1, 8))))
        if estado == "cancelled":
            STATUS_HIST.append(dict(order_id=oid, from_status="confirmed", to_status="cancelled", user_id=None,
                                    user_name="Sistema", timestamp=t0 + dt.timedelta(hours=R.randint(1, 72))))
        else:
            STATUS_HIST.append(dict(order_id=oid, from_status="confirmed", to_status="paid", user_id=None,
                                    user_name="Pasarela EnZona", timestamp=t0 + dt.timedelta(minutes=R.randint(4, 55))))
            if estado in ("shipped", "delivered"):
                STATUS_HIST.append(dict(order_id=oid, from_status="paid", to_status="shipped",
                                        user_id=11, user_name="Logística", timestamp=shipped_at))
            if estado == "delivered":
                STATUS_HIST.append(dict(order_id=oid, from_status="shipped", to_status="delivered",
                                        user_id=11, user_name="Logística", timestamp=delivered_at))
            if estado == "refunded":
                STATUS_HIST.append(dict(order_id=oid, from_status="paid", to_status="refunded", user_id=None,
                                        user_name="Conciliación EnZona",
                                        timestamp=t0 + dt.timedelta(days=R.randint(1, 6))))

        # --- pago --------------------------------------------------------------
        if pago_status is not None:
            pid = len(PAYMENTS) + 1
            creado_pago = fecha + dt.timedelta(minutes=R.randint(0, 6))
            webhook = None
            if pago_status == "completed":
                pesos_min = ([10, 14, 16, 16, 14, 12, 10, 8] if mes == "2026-10"
                             else [30, 26, 18, 10, 8, 5, 2, 1])
                webhook = creado_pago + dt.timedelta(minutes=R.choices([1, 3, 6, 9, 14, 22, 35, 60],
                                                                      weights=pesos_min, k=1)[0])
            elif pago_status == "refunded":
                webhook = creado_pago + dt.timedelta(minutes=R.randint(3, 40))
            verificacion = None
            verificado_por = None
            verificado_en = None
            if metodo in ("enzona_qr_statico", "transfermovil"):
                verificacion = f"REF-{R.randint(100000, 999999)}"
                if pago_status in ("completed", "refunded"):
                    verificado_por = "tesoreria@tienda.com"
                    verificado_en = creado_pago + dt.timedelta(minutes=R.randint(2, 240))
            metadata = {"gateway": "enzona" if metodo != "transfermovil" else "transfermovil"}
            if pago_status == "failed":
                metadata["error_code"] = R.choice(["4082", "4082", "500", "timeout"])
            if pago_status == "refunded":
                dias = R.randint(2, 4) if mes == "2026-11" else R.randint(5, 9)
                metadata["refund_at"] = _ts(creado_pago + dt.timedelta(days=dias))
                metadata["refund_days"] = dias
            PAYMENTS.append(dict(
                order_id=oid, user_id=uid, amount=total, method=metodo, status=pago_status,
                idempotency_key=f"seed-{mes}-{oid}-1",
                enzona_transaction_id=(f"EZ{R.randint(1000000000, 9999999999)}" if metodo.startswith("enzona") else None),
                qr_code=(f"https://qr.enzona.net/pay/{R.randint(10**9, 10**10)}" if metodo in ("enzona_qr", "enzona_qr_statico") else None),
                redirect_url=(f"https://api.enzona.net/payment/{R.randint(10**6, 10**7)}" if metodo == "enzona_wallet" else None),
                metadata=json.dumps(metadata, ensure_ascii=False),
                sender_phone=(f"5{R.randint(1000000, 9999999)}" if metodo == "transfermovil" else None),
                verification_reference=verificacion, verified_by=verificado_por, verified_at=verificado_en,
                webhook_received_at=webhook, created_at=creado_pago,
            ))
            # QR estático: alta en la tabla de pagos QR
            if metodo == "enzona_qr_statico":
                STATIC_QR.append(dict(
                    enzona_transaction_id=f"EZQR{R.randint(1000000000, 9999999999)}",
                    amount=total, status="assigned" if pago_status != "failed" else "unassigned",
                    payment_id=pid, order_id=oid,
                    received_at=creado_pago + dt.timedelta(minutes=R.randint(1, 20)),
                    assigned_at=(creado_pago + dt.timedelta(minutes=R.randint(5, 90)) if pago_status != "failed" else None),
                    assigned_by=("tesoreria@tienda.com" if pago_status != "failed" else None),
                    notes=None,
                ))

        # --- cupones ----------------------------------------------------------
        if cupon and estado != "cancelled":
            cid = {"REGRESO10": 1, "BIENVENIDO10": 2, "ENVIOGRATIS": 3}[cupon]
            COUPON_USAGES.append(dict(user_id=uid, coupon_id=cid, order_id=oid, created_at=fecha))
            USAGE_BY_COUPON[cupon] += 1

        # --- reservas de stock (solo oct/nov para no inflar el seed) ---------
        if mes in ("2026-10", "2026-11"):
            est_reserva = "deducted" if estado == "delivered" else (
                "released" if estado in ("cancelled", "refunded") else "reserved")
            for p, cant in lineas:
                RESERVAS.append(dict(order_id=oid, product_id=p["id"], quantity=cant,
                                     status=est_reserva, created_at=fecha))

        # --- estado del cliente ----------------------------------------------
        st = _user_states[uid]
        st["orders"] += 1
        if estado != "cancelled":
            st["valid_orders"] += 1
            if st["first_valid"] is None:
                st["first_valid"] = fecha
            st["last_valid"] = fecha



# ─────────────────────────────────────────────────────────────────────────────
# 7. Embudo (octubre y noviembre)
# ─────────────────────────────────────────────────────────────────────────────
FUNNEL_SPEC = {
    "2026-10": dict(visitas=6900, carrito=1180, checkout=845, compra=231),
    "2026-11": dict(visitas=7400, carrito=1490, checkout=1190, compra=268),
}
RUTAS = ["/", "/catalogo", "/catalogo?categoria=accesorios", "/producto/{id}", "/ofertas", "/buscar?q=ssd"]
RUTAS_CARRITO = ["/carrito", "/catalogo"]
RUTAS_CHECKOUT = ["/checkout", "/checkout/envio", "/checkout/pago"]
RUTAS_OTRAS = ["/rastreo", "/cuenta/pedidos", "/nosotros", "/contacto"]


def generar_funnel():
    for mes, spec in FUNNEL_SPEC.items():
        inicio = _inicio_mes(mes)
        dias = _dias_mes(mes)
        sesiones = []
        for _ in range(spec["visitas"]):
            dia = R.randint(1, dias)
            t = inicio.replace(day=dia, hour=R.choices(range(0, 24), weights=[1, 1, 1, 1, 1, 2, 3, 6, 9, 11, 12, 12, 10, 9, 9, 9, 9, 10, 11, 10, 7, 4, 2, 1], k=1)[0],
                               minute=R.randint(0, 59), second=R.randint(0, 59))
            sesiones.append(t)
        sesiones.sort()

        idx_carrito = set(R.sample(range(spec["visitas"]), spec["carrito"]))
        idx_checkout = set(R.sample(sorted(idx_carrito), spec["checkout"]))
        idx_compra = set(R.sample(sorted(idx_checkout), spec["compra"]))

        for i, t in enumerate(sesiones):
            sid = hashlib.md5(f"{mes}-{i}".encode()).hexdigest()
            uid = R.randint(4, 20) if R.random() < 0.18 else None
            ruta = R.choice(RUTAS).replace("{id}", str(R.randint(1, 28))) if R.random() < 0.7 else R.choice(RUTAS_OTRAS)
            FUNNEL.append(dict(event_type="visit", session_id=sid, user_id=uid, path=ruta, created_at=t))
            t2 = t
            if i in idx_carrito:
                t2 = t2 + dt.timedelta(minutes=R.randint(1, 30), seconds=R.randint(0, 59))
                FUNNEL.append(dict(event_type="cart", session_id=sid, user_id=uid, path=R.choice(RUTAS_CARRITO), created_at=t2))
                if i in idx_checkout:
                    t3 = t2 + dt.timedelta(minutes=R.randint(1, 20), seconds=R.randint(0, 59))
                    FUNNEL.append(dict(event_type="checkout", session_id=sid, user_id=uid, path=R.choice(RUTAS_CHECKOUT), created_at=t3))
                    if i in idx_compra:
                        t4 = t3 + dt.timedelta(minutes=R.randint(2, 15), seconds=R.randint(0, 59))
                        FUNNEL.append(dict(event_type="purchase", session_id=sid, user_id=uid, path="/checkout/confirmacion", created_at=t4))


# ─────────────────────────────────────────────────────────────────────────────
# 8. SRP / QR sin asignar
# ─────────────────────────────────────────────────────────────────────────────
def generar_qr_huerfanos():
    for mes, n in (("2026-10", 9), ("2026-11", 2)):
        inicio = _inicio_mes(mes)
        for _ in range(n):
            t = inicio.replace(day=R.randint(1, _dias_mes(mes)), hour=R.randint(8, 20), minute=R.randint(0, 59))
            STATIC_QR.append(dict(
                enzona_transaction_id=f"EZQR{R.randint(1000000000, 9999999999)}",
                amount=_money(R.choice([1450, 1890, 2180, 2450, 2890, 3600, 4250])),
                status="unassigned", payment_id=None, order_id=None, received_at=t,
                assigned_at=None, assigned_by=None,
                notes="Pago recibido por QR estático sin coincidencia inequívoca de monto/ventana.",
            ))


# ─────────────────────────────────────────────────────────────────────────────
# 9. KPIs
# ─────────────────────────────────────────────────────────────────────────────
def _fecha_txt(t):  # type: ignore[no-untyped-def]
    return None if t is None else _ts(t)


def _median(nums):
    nums = sorted(n for n in nums if n is not None)
    if not nums:
        return None
    n = len(nums)
    return nums[n // 2] if n % 2 else round((nums[n // 2 - 1] + nums[n // 2]) / 2, 2)


def kpis_mes(mes: str) -> dict:  # noqa: C901
    inicio = _inicio_mes(mes)
    fin = (inicio + dt.timedelta(days=_dias_mes(mes)))
    pedidos = [o for o in ORDERS if inicio <= o["created_at"] < fin]
    validos = [o for o in pedidos if o["status"] != "cancelled"]
    ids_validos = {o["id"] for o in validos}
    items = [i for i in ITEMS if i["order_id"] in {o["id"] for o in pedidos}]
    items_validos = [i for i in items if i["order_id"] in ids_validos]
    pagos = [p for p in PAYMENTS if inicio <= p["created_at"] < fin]

    ingresos = _money(sum(o["total"] for o in validos))
    ticket_base = [o["total"] for o in pedidos if o["status"] in ("paid", "shipped", "delivered", "refunded")]
    unidades = sum(i["quantity"] for i in items_validos)
    coste = _money(sum(PROD_BY_ID[i["product_id"]]["costo"] * i["quantity"] for i in items_validos))
    ingreso_mercancia = _money(sum(i["price"] * i["quantity"] for i in items_validos))
    descuento_validos = _money(sum(o["discount_amount"] for o in validos))
    base_margen = _money(ingreso_mercancia - descuento_validos)
    margen = _money(base_margen - coste)

    # mix por categoría
    cat = defaultdict(lambda: dict(unidades=0, ingresos=0.0, coste=0.0, pedidos=set()))
    for i in items_validos:
        c = PROD_BY_ID[i["product_id"]]["categoria"]
        cat[c]["unidades"] += i["quantity"]
        cat[c]["ingresos"] += i["price"] * i["quantity"]
        cat[c]["coste"] += PROD_BY_ID[i["product_id"]]["costo"] * i["quantity"]
        cat[c]["pedidos"].add(i["order_id"])
    categorias = [
        dict(categoria=c, unidades=v["unidades"], ingresos=_money(v["ingresos"]),
             coste=_money(v["coste"]), margen=_money(v["ingresos"] - v["coste"]),
             margen_pct=round(100 * (v["ingresos"] - v["coste"]) / v["ingresos"], 1) if v["ingresos"] else 0.0,
             pedidos=len(v["pedidos"]))
        for c, v in sorted(cat.items(), key=lambda kv: -kv[1]["ingresos"])
    ]

    # mix por producto
    pr = defaultdict(lambda: dict(unidades=0, ingresos=0.0, pedidos=set()))
    for i in items_validos:
        pr[i["product_id"]]["unidades"] += i["quantity"]
        pr[i["product_id"]]["ingresos"] += i["price"] * i["quantity"]
        pr[i["product_id"]]["pedidos"].add(i["order_id"])
    productos = [
        dict(id=pid, nombre=PROD_BY_ID[pid]["nombre"], categoria=PROD_BY_ID[pid]["categoria"],
             unidades=v["unidades"], ingresos=_money(v["ingresos"]), pedidos=len(v["pedidos"]))
        for pid, v in sorted(pr.items(), key=lambda kv: -kv[1]["ingresos"])
    ]

    # provincias
    prov = defaultdict(lambda: dict(pedidos=0, ingresos=0.0))
    for o in validos:
        d = json.loads(o["direccion_envio"])
        p = d.get("provincia") or "Sin provincia"
        prov[p]["pedidos"] += 1
        prov[p]["ingresos"] += o["total"]
    provincias = [dict(provincia=p, pedidos=v["pedidos"], ingresos=_money(v["ingresos"]))
                  for p, v in sorted(prov.items(), key=lambda kv: -kv[1]["ingresos"])]

    # métodos de pago
    mp = defaultdict(lambda: dict(intentos=0, validos=0, cancelados=0, ingresos=0.0))
    for o in pedidos:
        m = o["metodo_pago"]
        mp[m]["intentos"] += 1
        if o["status"] == "cancelled":
            mp[m]["cancelados"] += 1
        else:
            mp[m]["validos"] += 1
            mp[m]["ingresos"] += o["total"]
    metodos = [dict(metodo=m, intentos=v["intentos"], validos=v["validos"], cancelados=v["cancelados"],
                    ingresos=_money(v["ingresos"]))
               for m, v in sorted(mp.items(), key=lambda kv: -kv[1]["intentos"])]

    # pagos
    por_estado = defaultdict(int)
    for p in pagos:
        por_estado[p["status"]] += 1
    completados = por_estado["completed"]
    intentos = len(pagos)
    refund_days = [json.loads(p["metadata"]).get("refund_days") for p in pagos if p["status"] == "refunded"]
    webhooks = [p["webhook_received_at"] for p in pagos if p["webhook_received_at"] is not None]
    confirm_min = [round((w - p["created_at"]).total_seconds() / 60, 1) for p, w in
                   ((p, p["webhook_received_at"]) for p in pagos if p["webhook_received_at"] is not None)]

    # clientes
    compradores = {o["user_id"] for o in validos}
    nuevos = 0
    recurrentes = 0
    reactivados = 0
    for uid in compradores:
        st = _user_states[uid]
        primero = st["first_valid"]
        if primero is not None and inicio <= primero < fin:
            nuevos += 1
        previos = [o for o in ORDERS if o["user_id"] == uid and o["status"] != "cancelled" and o["created_at"] < inicio]
        if previos:
            ultimo = max(o["created_at"] for o in previos)
            if (inicio - ultimo).days > 90:
                reactivados += 1
            else:
                recurrentes += 1
    recompra = 0
    for uid in compradores:
        n = sum(1 for o in ORDERS if o["user_id"] == uid and o["status"] != "cancelled" and o["created_at"] < fin)
        if n >= 2:
            recompra += 1
    ingresos_por_cliente = defaultdict(float)
    for o in validos:
        ingresos_por_cliente[o["user_id"]] += o["total"]
    top_clientes = [
        dict(nombre=f"{USERS[u-1]['nombre']} {USERS[u-1]['apellido']}", provincia=USERS[u-1]["provincia"],
             pedidos=sum(1 for o in validos if o["user_id"] == u), ingresos=_money(v))
        for u, v in sorted(ingresos_por_cliente.items(), key=lambda kv: -kv[1])[:5]
    ]

    # cupones
    usos = [c for c in COUPON_USAGES if inicio <= c["created_at"] < fin]
    con_cupon = [o for o in validos if o["coupon_code"]]
    sin_cupon = [o for o in validos if not o["coupon_code"]]
    cupones = dict(
        usos=len(usos),
        pedidos_con_cupon=len(con_cupon),
        pct_pedidos_con_cupon=round(100 * len(con_cupon) / len(validos), 1) if validos else 0.0,
        descuento_total=_money(sum(o["discount_amount"] for o in pedidos)),
        ticket_con_cupon=_money(sum(o["total"] for o in con_cupon) / len(con_cupon)) if con_cupon else None,
        ticket_sin_cupon=_money(sum(o["total"] for o in sin_cupon) / len(sin_cupon)) if sin_cupon else None,
        pedidos_envio_gratis=sum(1 for o in pedidos if o["free_shipping"]),
        pct_envio_gratis=round(100 * sum(1 for o in pedidos if o["free_shipping"]) / len(pedidos), 1),
    )

    # envíos
    entregados = [o for o in pedidos if o["status"] == "delivered"]
    dias_entrega = [(o["delivered_at"] - o["created_at"]).total_seconds() / 86400 for o in entregados if o["delivered_at"]]
    a_tiempo = [d for d in dias_entrega if d <= 7]
    envios = dict(
        sla_dias=7,
        domicilio=sum(1 for o in pedidos if o["tipo_envio"] == "domicilio"),
        recogida=sum(1 for o in pedidos if o["tipo_envio"] == "punto_recogida"),
        enviados=sum(1 for o in pedidos if o["shipped_at"]),
        entregados=len(entregados),
        tasa_entrega=round(100 * len(entregados) / len(validos), 1) if validos else 0.0,
        dias_mediana=_median([round(d, 2) for d in dias_entrega]),
        a_tiempo_pct=round(100 * len(a_tiempo) / len(dias_entrega), 1) if dias_entrega else 0.0,
        con_tracking=sum(1 for o in pedidos if o["tracking_number"]),
        pct_tracking=round(100 * sum(1 for o in pedidos if o["tracking_number"]) / len(pedidos), 1),
        pct_tracking_envios=round(
            100 * sum(1 for o in pedidos if o["tracking_number"] and o["status"] in ("shipped", "delivered"))
            / max(sum(1 for o in pedidos if o["status"] in ("shipped", "delivered")), 1), 1),
        ingreso_envio=_money(sum(o["shipping_cost"] for o in pedidos)),
    )

    # QR estático del mes (asignados y sin asignar)
    qr_mes = [q for q in STATIC_QR if inicio <= q["received_at"] < fin]
    qr = dict(
        total=len(qr_mes),
        sin_asignar=sum(1 for q in qr_mes if q["status"] == "unassigned"),
        asignados=sum(1 for q in qr_mes if q["status"] == "assigned"),
        monto_sin_asignar=_money(sum(q["amount"] or 0 for q in qr_mes if q["status"] == "unassigned")),
    )

    # stock de cierre (diciembre no se simula: se usa el estado actual de noviembre)
    stock = None
    if mes == "2026-11":
        vendidos_nov = defaultdict(int)
        for i in items_validos:
            vendidos_nov[i["product_id"]] += i["quantity"]
        coberturas = []
        for p in PRODUCTOS:
            v = vendidos_nov.get(p["id"], 0)
            coberturas.append(dict(
                id=p["id"], nombre=p["nombre"], categoria=p["categoria"], disponible=p["stock"],
                reservado=0, minimo=p["stock_min"], coste=p["costo"], precio=p["precio"],
                unidades_mes=v,
                cobertura_dias=(round(p["stock"] / (v / 30), 0) if v else None),
            ))
        stock = dict(
            skus=len(PRODUCTOS),
            agotados=sum(1 for c in coberturas if c["disponible"] == 0),
            bajo_minimo=sum(1 for c in coberturas if 0 < c["disponible"] <= c["minimo"]),
            unidades_disponibles=sum(c["disponible"] for c in coberturas),
            cobertura_global_dias=round(sum(c["disponible"] for c in coberturas) / (unidades / 30), 0) if unidades else None,
            detalle=sorted(coberturas, key=lambda c: -(c["unidades_mes"])),
        )

    # serie diaria
    por_dia = defaultdict(lambda: dict(pedidos=0, validos=0, ingresos=0.0))
    for o in pedidos:
        k = o["created_at"].strftime("%Y-%m-%d")
        por_dia[k]["pedidos"] += 1
        if o["status"] != "cancelled":
            por_dia[k]["validos"] += 1
            por_dia[k]["ingresos"] += o["total"]
    serie = [dict(dia=k, **{kk: (_money(vv) if kk == "ingresos" else vv) for kk, vv in v.items()})
             for k, v in sorted(por_dia.items())]

    return dict(
        mes=mes,
        etiqueta=_NOMBRE_MES[mes],
        periodo=f"{inicio:%Y-%m-%d} → {fin - dt.timedelta(days=1):%Y-%m-%d}",
        pedidos_total=len(pedidos),
        pedidos_validos=len(validos),
        tasa_validos=round(100 * len(validos) / len(pedidos), 1),
        ingresos=ingresos,
        ticket_medio=_money(sum(ticket_base) / len(ticket_base)) if ticket_base else 0.0,
        unidades=unidades,
        descuentos=_money(sum(o["discount_amount"] for o in pedidos)),
        envio=_money(sum(o["shipping_cost"] for o in pedidos)),
        cancelados=sum(1 for o in pedidos if o["status"] == "cancelled"),
        tasa_cancelacion=round(100 * sum(1 for o in pedidos if o["status"] == "cancelled") / len(pedidos), 1),
        reembolsados=sum(1 for o in pedidos if o["status"] == "refunded"),
        tasa_reembolso=round(100 * sum(1 for o in pedidos if o["status"] == "refunded") / len(pedidos), 1),
        ingresos_cancelados=_money(sum(o["total"] for o in pedidos if o["status"] == "cancelled")),
        ingresos_reembolsados=_money(sum(o["total"] for o in pedidos if o["status"] == "refunded")),
        ticket_valido=_money(ingresos / len(validos)) if validos else 0.0,
        valor_cancelado_estimado=_money(
            sum(1 for o in pedidos if o["status"] == "cancelled") * (ingresos / len(validos))
        ) if validos else 0.0,
        margen=margen,
        margen_pct=round(100 * margen / base_margen, 1) if base_margen else 0.0,
        ingreso_mercancia=ingreso_mercancia,
        base_margen=base_margen,
        coste=coste,
        cobertura_coste_pct=round(100 * sum(i["quantity"] for i in items_validos if PROD_BY_ID[i["product_id"]]["costo"] > 0) / unidades, 1) if unidades else 0.0,
        categorias=categorias,
        productos=productos,
        provincias=provincias,
        metodos_pago=metodos,
        pagos=dict(
            intentos=intentos, completados=completados,
            fallidos=por_estado["failed"], reembolsados=por_estado["refunded"],
            pendientes_verificacion=por_estado["pending_verification"],
            exito_pct=round(100 * completados / intentos, 1) if intentos else 0.0,
            monto_completado=_money(sum(p["amount"] for p in pagos if p["status"] == "completed")),
            monto_fallido=_money(sum(p["amount"] for p in pagos if p["status"] == "failed")),
            monto_reembolsado=_money(sum(p["amount"] for p in pagos if p["status"] == "refunded")),
            confirmacion_mediana_min=_median(confirm_min),
            reembolso_mediana_dias=_median(refund_days),
            pedidos_sin_pago=sum(1 for o in pedidos if o["status"] in ("delivered", "paid", "shipped")
                                 and not any(p["order_id"] == o["id"] for p in PAYMENTS)),
        ),
        clientes=dict(
            compradores=len(compradores), nuevos=nuevos, recurrentes=recurrentes, reactivados=reactivados,
            pct_recurrentes=round(100 * (recurrentes + reactivados) / len(compradores), 1) if compradores else 0.0,
            pedidos_por_cliente=round(len(validos) / len(compradores), 2) if compradores else 0.0,
            recompra_pct=round(100 * recompra / len(compradores), 1) if compradores else 0.0,
            top_clientes=top_clientes,
        ),
        cupones=cupones,
        envios=envios,
        stock=stock,
        qr=qr,
        serie_diaria=serie,
        motivos_cancelacion=dict(
            pago_fallido=sum(1 for o in pedidos if o["status"] == "cancelled" and o["notas"] and MOTIVO_TEXTO["pago_fallido"] == o["notas"]),
            sin_stock=sum(1 for o in pedidos if o["status"] == "cancelled" and o["notas"] and MOTIVO_TEXTO["sin_stock"] == o["notas"]),
            desistimiento=sum(1 for o in pedidos if o["status"] == "cancelled" and o["notas"] and MOTIVO_TEXTO["desistimiento"] == o["notas"]),
            duplicado=sum(1 for o in pedidos if o["status"] == "cancelled" and o["notas"] and MOTIVO_TEXTO["duplicado"] == o["notas"]),
        ),
    )


_NOMBRE_MES = {
    "2026-01": "Enero 2026", "2026-02": "Febrero 2026", "2026-03": "Marzo 2026",
    "2026-04": "Abril 2026", "2026-05": "Mayo 2026", "2026-06": "Junio 2026",
    "2026-07": "Julio 2026", "2026-08": "Agosto 2026", "2026-09": "Septiembre 2026",
    "2026-10": "Octubre 2026", "2026-11": "Noviembre 2026",
}


def kpis_funnel(mes: str) -> dict:
    inicio = _inicio_mes(mes)
    fin = inicio + dt.timedelta(days=_dias_mes(mes))
    ev = [e for e in FUNNEL if inicio <= e["created_at"] < fin]
    c = defaultdict(int)
    for e in ev:
        c[e["event_type"]] += 1
    visitas, carrito, checkout, compra = c["visit"], c["cart"], c["checkout"], c["purchase"]
    return dict(
        visitas=visitas, carrito=carrito, checkout=checkout, compra=compra,
        pct_visita_carrito=round(100 * carrito / visitas, 1) if visitas else 0.0,
        pct_carrito_checkout=round(100 * checkout / carrito, 1) if carrito else 0.0,
        pct_checkout_compra=round(100 * compra / checkout, 1) if checkout else 0.0,
        pct_conversion=round(100 * compra / visitas, 2) if visitas else 0.0,
    )


def delta(a: float | None, b: float | None) -> dict:
    if a is None or b is None:
        return dict(abs=None, pct=None)
    return dict(abs=round(b - a, 2), pct=(round(100 * (b - a) / a, 1) if a else None))


# ─────────────────────────────────────────────────────────────────────────────
# 10. Serialización SQL
# ─────────────────────────────────────────────────────────────────────────────
def q(v):  # type: ignore[no-untyped-def]
    if v is None:
        return "NULL"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, (int, float)):
        return str(v)
    if isinstance(v, dt.datetime):
        return "'" + v.strftime("%Y-%m-%d %H:%M:%S") + "'"
    txt = str(v).replace("'", "''")
    return "'" + txt + "'"


def _col(nombre: str) -> str:
    """Cita identificadores camelCase (p. ej. creadoPor de analytics_snapshots)."""
    return '"' + nombre + '"' if any(c.isupper() for c in nombre) else nombre


def insertar(table: str, cols: list[str], rows: list[dict], lote: int = 200) -> list[str]:
    out = []
    for i in range(0, len(rows), lote):
        bloque = rows[i:i + lote]
        valores = ",\n".join(
            "(" + ", ".join(q(r.get(c)) for c in cols) + ")" for r in bloque
        )
        out.append(f"INSERT INTO {table} ({', '.join(_col(c) for c in cols)}) VALUES\n{valores};")
    return out


# ─────────────────────────────────────────────────────────────────────────────
# 11. Programa principal
# ─────────────────────────────────────────────────────────────────────────────
def main():
    os.makedirs(CSV_DIR, exist_ok=True)
    R.seed(SEMILLA)

    # personal interno
    crear_usuario("admin", "Administrador", "Tienda", dt.datetime(2025, 1, 2), provincia="La Habana", segmento="staff")
    crear_usuario("gestor_tienda", "Yamilé", "Rodríguez", dt.datetime(2025, 1, 5), provincia="La Habana", segmento="staff")
    crear_usuario("solo_lectura", "Análisis", "Comercial", dt.datetime(2025, 2, 1), provincia="La Habana", segmento="staff")

    # base de clientes histórica
    for _ in range(460):
        creado = dt.datetime(2025, 2, 1) + dt.timedelta(days=R.randint(0, 545), hours=R.randint(8, 20))
        crear_usuario("usuario", R.choice(NOMBRES), R.choice(APELLIDOS), creado, segmento=R.choice(["activo", "activo", "vip", "inactivo"]))

    for spec in MESES:
        crear_mes(spec)

    generar_qr_huerfanos()
    generar_funnel()

    # productos
    for p in PRODUCTOS:
        PRODUCTS_ROWS.append(dict(
            id=p["id"], odoo_id=1000 + p["id"], codigo=p["codigo"], nombre=p["nombre"],
            descripcion=f"{p['nombre']} — {p['categoria']}. Garantía 12 meses. Distribución nacional.",
            precio=p["precio"], cost_price=p["costo"], stock=p["stock"], categoria=p["categoria"],
            etiqueta=p["etiqueta"], calificacion=round(R.uniform(3.9, 5.0), 2), activo=True,
            especificaciones=json.dumps({"Garantía": "12 meses", "Marca": "Genérico", "Origen": "Importado"}, ensure_ascii=False),
        ))

    # reservado de stock a partir de pedidos abiertos de noviembre
    reservado = defaultdict(int)
    abiertos = {o["id"] for o in ORDERS if o["created_at"] >= dt.datetime(2026, 11, 1)
                and o["status"] in ("confirmed", "paid", "shipped")}
    for i in ITEMS:
        if i["order_id"] in abiertos:
            reservado[i["product_id"]] += i["quantity"]
    for p in PRODUCTOS:
        p["reservado"] = reservado.get(p["id"], 0)

    oct_k = kpis_mes("2026-10")
    nov_k = kpis_mes("2026-11")
    sep_k = kpis_mes("2026-09")
    ago_k = kpis_mes("2026-08")

    # snapshots de cierre
    snapshots = [
        dict(etiqueta="Cierre octubre 2026 · Q4", dias=31, desde="2026-10-01", hasta="2026-10-31",
             kpis=json.dumps(dict(
                 ingresos=oct_k["ingresos"], pedidos_validos=oct_k["pedidos_validos"],
                 pedidos_total=oct_k["pedidos_total"], ticket_medio=oct_k["ticket_medio"],
                 ticket_valido=oct_k["ticket_valido"],
                 tasa_cancelacion=oct_k["tasa_cancelacion"], pagos_exito_pct=oct_k["pagos"]["exito_pct"],
                 skus_agotados=3, skus_bajo_minimo=5, conversion_pct=kpis_funnel("2026-10")["pct_conversion"],
                 clientes_nuevos=oct_k["clientes"]["nuevos"], reactivados=oct_k["clientes"]["reactivados"],
             ), ensure_ascii=False),
             creadoPor="direccion.comercial@tienda.com"),
        dict(etiqueta="Cierre noviembre 2026 · Q4", dias=30, desde="2026-11-01", hasta="2026-11-30",
             kpis=json.dumps(dict(
                 ingresos=nov_k["ingresos"], pedidos_validos=nov_k["pedidos_validos"],
                 pedidos_total=nov_k["pedidos_total"], ticket_medio=nov_k["ticket_medio"],
                 ticket_valido=nov_k["ticket_valido"],
                 tasa_cancelacion=nov_k["tasa_cancelacion"], pagos_exito_pct=nov_k["pagos"]["exito_pct"],
                 skus_agotados=nov_k["stock"]["agotados"], skus_bajo_minimo=nov_k["stock"]["bajo_minimo"],
                 conversion_pct=kpis_funnel("2026-11")["pct_conversion"],
                 clientes_nuevos=nov_k["clientes"]["nuevos"], reactivados=nov_k["clientes"]["reactivados"],
             ), ensure_ascii=False),
             creadoPor="direccion.comercial@tienda.com"),
    ]

    # ── KPIs consolidados ────────────────────────────────────────────────────
    funnel_oct, funnel_nov = kpis_funnel("2026-10"), kpis_funnel("2026-11")

    # cohorte: nuevos de octubre que compran en noviembre
    nuevos_oct = [u["id"] for u in USERS if _user_states[u["id"]]["first_valid"] is not None
                  and dt.datetime(2026, 10, 1) <= _user_states[u["id"]]["first_valid"] < dt.datetime(2026, 11, 1)]
    retenidos = [u for u in nuevos_oct if any(o["user_id"] == u and o["status"] != "cancelled"
                                              and o["created_at"] >= dt.datetime(2026, 11, 1) for o in ORDERS)]
    cohorte_oct = dict(
        nuevos=len(nuevos_oct), retenidos=len(retenidos),
        retencion_pct=round(100 * len(retenidos) / len(nuevos_oct), 1) if nuevos_oct else 0.0,
    )

    # serie mensual
    serie_mensual = []
    for spec in MESES:
        k = kpis_mes(spec["mes"])
        serie_mensual.append(dict(mes=spec["mes"], etiqueta=k["etiqueta"], total=k["pedidos_total"],
                                  validos=k["pedidos_validos"], ingresos=k["ingresos"],
                                  ticket=k["ticket_medio"], cancelacion=k["tasa_cancelacion"]))

    # series semanales oct/nov
    def semanal(mes: str):
        inicio = _inicio_mes(mes)
        salida = []
        for semana in range(1, 6):
            a = inicio + dt.timedelta(days=(semana - 1) * 7)
            b = min(a + dt.timedelta(days=7), inicio + dt.timedelta(days=_dias_mes(mes)))
            if a >= inicio + dt.timedelta(days=_dias_mes(mes)):
                continue
            ped = [o for o in ORDERS if a <= o["created_at"] < b]
            val = [o for o in ped if o["status"] != "cancelled"]
            salida.append(dict(semana=semana, desde=a.strftime("%d/%m"), hasta=(b - dt.timedelta(days=1)).strftime("%d/%m"),
                               pedidos=len(ped), validos=len(val), ingresos=_money(sum(o["total"] for o in val)),
                               cancelados=sum(1 for o in ped if o["status"] == "cancelled")))
        return salida

    # puente de ingresos: volumen × tasa de pedidos válidos × ticket por válido
    tv_o = oct_k["ingresos"] / oct_k["pedidos_validos"]
    tv_n = nov_k["ingresos"] / nov_k["pedidos_validos"]
    rv_o = oct_k["pedidos_validos"] / oct_k["pedidos_total"]
    rv_n = nov_k["pedidos_validos"] / nov_k["pedidos_total"]
    paso1 = nov_k["pedidos_total"] * rv_o * tv_o
    paso2 = nov_k["pedidos_total"] * rv_n * tv_o
    puente = dict(
        inicio=_money(oct_k["ingresos"]),
        efecto_volumen=_money(paso1 - oct_k["ingresos"]),
        efecto_cancelacion=_money(paso2 - paso1),
        efecto_ticket=_money(nov_k["ingresos"] - paso2),
        final=_money(nov_k["ingresos"]),
        var_total=_money(nov_k["ingresos"] - oct_k["ingresos"]),
        pedidos_extra=nov_k["pedidos_total"] - oct_k["pedidos_total"],
        validos_extra=nov_k["pedidos_validos"] - oct_k["pedidos_validos"],
        ticket_valido_oct=_money(tv_o),
        ticket_valido_nov=_money(tv_n),
    )

    kpis = dict(
        meta=dict(
            dataset="SEED-Q4-2026",
            semilla=SEMILLA,
            generado=_ts(HOY),
            moneda="CUP",
            zona_horaria="America/New_York (hora local del servidor)",
            rango="2026-01-01 → 2026-11-30",
            foco="2026-10-01 → 2026-11-30 (Q4 2026, meses 1 y 2)",
            tablas_16=True,
            total_pedidos=len(ORDERS),
            total_items=len(ITEMS),
            total_pagos=len(PAYMENTS),
            total_clientes=sum(1 for u in USERS if u["rol"] == "usuario"),
            total_eventos_embudo=len(FUNNEL),
        ),
        oct=oct_k,
        nov=nov_k,
        sep=sep_k,
        ago=ago_k,
        delta=dict(
            ingresos=delta(oct_k["ingresos"], nov_k["ingresos"]),
            pedidos_validos=delta(oct_k["pedidos_validos"], nov_k["pedidos_validos"]),
            ticket_medio=delta(oct_k["ticket_medio"], nov_k["ticket_medio"]),
            ticket_valido=delta(oct_k["ticket_valido"], nov_k["ticket_valido"]),
            unidades=delta(oct_k["unidades"], nov_k["unidades"]),
            tasa_cancelacion=delta(oct_k["tasa_cancelacion"], nov_k["tasa_cancelacion"]),
            margen=delta(oct_k["margen"], nov_k["margen"]),
            margen_pct=delta(oct_k["margen_pct"], nov_k["margen_pct"]),
            pagos_exito=delta(oct_k["pagos"]["exito_pct"], nov_k["pagos"]["exito_pct"]),
            conversion=delta(funnel_oct["pct_conversion"], funnel_nov["pct_conversion"]),
            clientes_nuevos=delta(oct_k["clientes"]["nuevos"], nov_k["clientes"]["nuevos"]),
            compradores=delta(oct_k["clientes"]["compradores"], nov_k["clientes"]["compradores"]),
            recompra=delta(oct_k["clientes"]["recompra_pct"], nov_k["clientes"]["recompra_pct"]),
            entregas_tiempo=delta(oct_k["envios"]["a_tiempo_pct"], nov_k["envios"]["a_tiempo_pct"]),
            dias_entrega=delta(oct_k["envios"]["dias_mediana"], nov_k["envios"]["dias_mediana"]),
            reembolso_dias=delta(oct_k["pagos"]["reembolso_mediana_dias"], nov_k["pagos"]["reembolso_mediana_dias"]),
        ),
        funnel=dict(oct=funnel_oct, nov=funnel_nov),
        puente=puente,
        cohorte_oct=cohorte_oct,
        serie_mensual=serie_mensual,
        semanal=dict(oct=semanal("2026-10"), nov=semanal("2026-11")),
    )

    # ── SQL ──────────────────────────────────────────────────────────────────
    sql = [
        "-- =============================================================================",
        "--  SEED-Q4-2026 · Datos simulados del informe comercial Q4 2026",
        "--  Generado por generate_seed.py — NO editar a mano (regenerar con: python generate_seed.py)",
        "--  Octubre 2026 = mes 1 (indicadores flojos) · Noviembre 2026 = mes 2 (recuperación)",
        "--  Cargar SIEMPRE después de 01_ddl.sql y sobre una base dedicada.",
        "-- =============================================================================",
        "SET client_min_messages = warning;",
        "SET TIME ZONE 'America/New_York';",
        "BEGIN;",
        "",
        f"-- Volumen: {len(ORDERS)} pedidos, {len(ITEMS)} líneas, {len(PAYMENTS)} pagos, "
        f"{len(USERS)} usuarios, {len(FUNNEL)} eventos de embudo",
        "",
    ]

    cols_users = ["id", "nombre", "apellido", "telefono", "direcciones", "email", "password_hash", "activo",
                  "email_verificado", "rol", "created_at", "segmento", "notas"]
    filas_users = [dict(id=u["id"], nombre=u["nombre"], apellido=u["apellido"], telefono=u["telefono"],
                        direcciones=u["direcciones"], email=u["email"], password_hash=u["password_hash"],
                        activo=True, email_verificado=u["email_verificado"], rol=u["rol"],
                        created_at=u["created_at"], segmento=u["segmento"], notas=u["notas"]) for u in USERS]
    sql += ["-- ── users ──"] + insertar("users", cols_users, filas_users) + [""]

    cols_prod = ["id", "odoo_id", "codigo", "nombre", "descripcion", "precio", "cost_price", "stock",
                 "categoria", "etiqueta", "calificacion", "activo", "especificaciones"]
    sql += ["-- ── products ──"] + insertar("products", cols_prod, PRODUCTS_ROWS) + [""]

    sql += ["-- ── shipping ──"]
    zonas_rows = []
    for nombre, z in ZONAS.items():
        zonas_rows.append(dict(id=z["id"], nombre=f"Zona {nombre}", provincias=",".join(z["provincias"]),
                               tarifa_fija=z["tarifa"], envio_gratis_desde=z["gratis_desde"],
                               metodos_envio="domicilio,punto_recogida", activo=True))
    sql += insertar("shipping_zones", ["id", "nombre", "provincias", "tarifa_fija", "envio_gratis_desde",
                                       "metodos_envio", "activo"], zonas_rows)
    sql += insertar("shipping_localidades", ["provincia", "municipio", "nombre", "tarifa_fija", "activo"],
                    [dict(provincia=a, municipio=b, nombre=c, tarifa_fija=d, activo=True) for a, b, c, d in LOCALIDADES])
    sql += insertar("pickup_locations", ["id", "nombre", "direccion", "municipio", "provincia", "horario", "telefono", "activo"],
                    [dict(id=a, nombre=b, direccion=c, municipio=d, provincia=e, horario=f, telefono=g, activo=True)
                     for a, b, c, d, e, f, g in PICKUPS])
    sql += [""]

    sql += ["-- ── coupons ──"]
    coupons_rows = [
        dict(id=1, code="REGRESO10", discount_percent=10.0, description="10 % de descuento · campaña de recuperación Q4",
             usage_limit=300, used_count=USAGE_BY_COUPON.get("REGRESO10", 0), valid_from=dt.datetime(2026, 11, 1),
             valid_until=dt.datetime(2026, 12, 1), min_order_amount=0, free_shipping=False, per_user_limit=1,
             created_at=dt.datetime(2026, 10, 28)),
        dict(id=2, code="BIENVENIDO10", discount_percent=10.0, description="10 % para clientes nuevos",
             usage_limit=500, used_count=USAGE_BY_COUPON.get("BIENVENIDO10", 0), valid_from=dt.datetime(2026, 11, 1),
             valid_until=dt.datetime(2026, 12, 1), min_order_amount=0, free_shipping=False, per_user_limit=1,
             created_at=dt.datetime(2026, 10, 28)),
        dict(id=3, code="ENVIOGRATIS", discount_percent=0.0, description="Envío gratuito en el pedido",
             usage_limit=200, used_count=USAGE_BY_COUPON.get("ENVIOGRATIS", 0), valid_from=dt.datetime(2026, 11, 1),
             valid_until=dt.datetime(2026, 12, 1), min_order_amount=0, free_shipping=True, per_user_limit=1,
             created_at=dt.datetime(2026, 10, 28)),
        dict(id=4, code="AHORRO20", discount_percent=20.0, description="20 % de descuento especial (histórico, sin uso en Q4)",
             usage_limit=50, used_count=0, valid_from=dt.datetime(2026, 1, 1), valid_until=dt.datetime(2026, 9, 30),
             min_order_amount=0, free_shipping=False, per_user_limit=1, created_at=dt.datetime(2026, 1, 2)),
        dict(id=5, code="PRIMA5", discount_percent=5.0, description="5 % para primeros clientes (histórico, sin uso en Q4)",
             usage_limit=200, used_count=0, valid_from=dt.datetime(2026, 1, 1), valid_until=dt.datetime(2026, 9, 30),
             min_order_amount=0, free_shipping=False, per_user_limit=1, created_at=dt.datetime(2026, 1, 2)),
    ]
    sql += insertar("coupons", ["id", "code", "discount_percent", "description", "usage_limit", "used_count",
                                "valid_from", "valid_until", "min_order_amount", "free_shipping", "per_user_limit",
                                "created_at"], coupons_rows)
    sql += [""]

    sql += ["-- ── orders ──"]
    cols_orders = ["id", "user_id", "total", "status", "direccion_envio", "tipo_envio", "punto_recogida_id",
                   "metodo_pago", "tracking_number", "carrier", "shipping_cost", "shipped_at", "delivered_at",
                   "notas", "coupon_code", "discount_percent", "discount_amount", "free_shipping", "subtotal",
                   "created_at"]
    filas_orders = [dict(o) for o in ORDERS]
    sql += insertar("orders", cols_orders, filas_orders) + [""]

    sql += ["-- ── order_items ──"]
    sql += insertar("order_items", ["order_id", "product_id", "nombre", "price", "quantity", "created_at"], ITEMS) + [""]

    sql += ["-- ── coupon_usages ──"]
    sql += insertar("coupon_usages", ["user_id", "coupon_id", "order_id", "created_at"], COUPON_USAGES) + [""]

    sql += ["-- ── payments ──"]
    cols_pay = ["order_id", "user_id", "amount", "method", "status", "idempotency_key", "enzona_transaction_id",
                "qr_code", "redirect_url", "metadata", "sender_phone", "verification_reference", "verified_by",
                "verified_at", "webhook_received_at", "created_at"]
    sql += insertar("payments", cols_pay, PAYMENTS) + [""]

    sql += ["-- ── order_status_history ──"]
    sql += insertar("order_status_history", ["order_id", "from_status", "to_status", "user_id", "user_name", "timestamp"],
                    STATUS_HIST) + [""]

    sql += ["-- ── funnel_events (octubre y noviembre) ──"]
    sql += insertar("funnel_events", ["event_type", "session_id", "user_id", "path", "created_at"], FUNNEL, lote=300) + [""]

    sql += ["-- ── inventory_items ──"]
    sql += insertar("inventory_items", ["product_id", "stock_disponible", "stock_reservado", "stock_minimo", "odoo_synced_at"],
                    [dict(product_id=p["id"], stock_disponible=p["stock"], stock_reservado=p["reservado"],
                          stock_minimo=p["stock_min"], odoo_synced_at=dt.datetime(2026, 11, 30, 6, 10)) for p in PRODUCTOS]) + [""]

    sql += ["-- ── stock_reservations (oct/nov) ──"]
    sql += insertar("stock_reservations", ["order_id", "product_id", "quantity", "status", "created_at"], RESERVAS) + [""]

    sql += ["-- ── analytics_snapshots ──"]
    sql += insertar("analytics_snapshots", ["etiqueta", "dias", "desde", "hasta", "kpis", "creadoPor"], snapshots) + [""]

    sql += ["-- ── static_qr_payments ──"]
    sql += insertar("static_qr_payments", ["enzona_transaction_id", "amount", "status", "payment_id", "order_id",
                                           "received_at", "assigned_at", "assigned_by", "notes"], STATIC_QR) + [""]

    # secuencias alineadas
    sql += [
        "-- ── secuencias alineadas con los IDs insertados ──",
        "SELECT setval('users_id_seq', (SELECT MAX(id) FROM users));",
        "SELECT setval('products_id_seq', (SELECT MAX(id) FROM products));",
        "SELECT setval('orders_id_seq', (SELECT MAX(id) FROM orders));",
        "SELECT setval('order_items_id_seq', (SELECT MAX(id) FROM order_items));",
        "SELECT setval('payments_id_seq', (SELECT MAX(id) FROM payments));",
        "SELECT setval('coupons_id_seq', (SELECT MAX(id) FROM coupons));",
        "SELECT setval('coupon_usages_id_seq', (SELECT MAX(id) FROM coupon_usages));",
        "SELECT setval('order_status_history_id_seq', (SELECT MAX(id) FROM order_status_history));",
        "SELECT setval('funnel_events_id_seq', (SELECT MAX(id) FROM funnel_events));",
        "SELECT setval('inventory_items_id_seq', (SELECT MAX(id) FROM inventory_items));",
        "SELECT setval('stock_reservations_id_seq', (SELECT MAX(id) FROM stock_reservations));",
        "SELECT setval('analytics_snapshots_id_seq', (SELECT MAX(id) FROM analytics_snapshots));",
        "SELECT setval('static_qr_payments_id_seq', (SELECT MAX(id) FROM static_qr_payments));",
        "SELECT setval('shipping_zones_id_seq', (SELECT MAX(id) FROM shipping_zones));",
        "SELECT setval('shipping_localidades_id_seq', (SELECT MAX(id) FROM shipping_localidades));",
        "SELECT setval('pickup_locations_id_seq', (SELECT MAX(id) FROM pickup_locations));",
        "",
        "COMMIT;",
        "",
        "ANALYZE;",
    ]

    with open(SQL_OUT, "w", encoding="utf-8", newline="\n") as fh:
        fh.write("\n".join(sql) + "\n")

    # ── CSV ──────────────────────────────────────────────────────────────────
    def dump_csv(nombre, cols, rows):
        with open(os.path.join(CSV_DIR, nombre), "w", encoding="utf-8", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=cols)
            w.writeheader()
            for r in rows:
                w.writerow({c: r.get(c) for c in cols})

    dump_csv("users.csv", cols_users, filas_users)
    dump_csv("products.csv", cols_prod, PRODUCTS_ROWS)
    dump_csv("orders.csv", cols_orders, filas_orders)
    dump_csv("order_items.csv", ["order_id", "product_id", "nombre", "price", "quantity", "created_at"], ITEMS)
    dump_csv("payments.csv", cols_pay, PAYMENTS)
    dump_csv("coupons.csv", ["id", "code", "discount_percent", "description", "usage_limit", "used_count",
                             "valid_from", "valid_until", "min_order_amount", "free_shipping", "per_user_limit",
                             "created_at"], coupons_rows)
    dump_csv("coupon_usages.csv", ["user_id", "coupon_id", "order_id", "created_at"], COUPON_USAGES)
    dump_csv("order_status_history.csv", ["order_id", "from_status", "to_status", "user_id", "user_name", "timestamp"], STATUS_HIST)
    dump_csv("funnel_events.csv", ["event_type", "session_id", "user_id", "path", "created_at"], FUNNEL)
    dump_csv("inventory_items.csv", ["product_id", "stock_disponible", "stock_reservado", "stock_minimo", "odoo_synced_at"],
             [dict(product_id=p["id"], stock_disponible=p["stock"], stock_reservado=p["reservado"],
                   stock_minimo=p["stock_min"], odoo_synced_at=dt.datetime(2026, 11, 30, 6, 10)) for p in PRODUCTOS])
    dump_csv("stock_reservations.csv", ["order_id", "product_id", "quantity", "status", "created_at"], RESERVAS)
    dump_csv("analytics_snapshots.csv", ["etiqueta", "dias", "desde", "hasta", "kpis", "creadoPor"], snapshots)
    dump_csv("static_qr_payments.csv", ["enzona_transaction_id", "amount", "status", "payment_id", "order_id",
                                        "received_at", "assigned_at", "assigned_by", "notes"], STATIC_QR)

    # ── KPIs JSON ────────────────────────────────────────────────────────────
    with open(KPIS_OUT, "w", encoding="utf-8", newline="\n") as fh:
        json.dump(kpis, fh, ensure_ascii=False, indent=2)

    # ── resumen ──────────────────────────────────────────────────────────────
    resumen = _resumen_md(kpis)
    with open(RESUMEN_OUT, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(resumen)

    print("OK · dataset generado")
    print(f"  {len(ORDERS)} pedidos · {len(ITEMS)} líneas · {len(PAYMENTS)} pagos · {len(USERS)} usuarios")
    print(f"  {len(FUNNEL)} eventos de embudo · {len(STATIC_QR)} pagos QR")
    print(f"  octubre: {kpis['oct']['pedidos_validos']} válidos / {kpis['oct']['ingresos']:,} CUP")
    print(f"  noviembre: {kpis['nov']['pedidos_validos']} válidos / {kpis['nov']['ingresos']:,} CUP")
    print(f"  SQL: {os.path.getsize(SQL_OUT)/1024:.0f} KB")


def _fmt(n, dec=0):
    if n is None:
        return "—"
    if dec:
        return f"{n:,.{dec}f}".replace(",", " ")
    return f"{round(n):,}".replace(",", " ")


def _resumen_md(k: dict) -> str:
    o, n = k["oct"], k["nov"]
    d = k["delta"]
    lineas = [
        "# Dataset simulado SEED-Q4-2026 · resumen",
        "",
        f"- **Generado:** {k['meta']['generado']} · semilla `{k['meta']['semilla']}`",
        f"- **Universo:** {k['meta']['total_clientes']} clientes · {k['meta']['total_pedidos']} pedidos · "
        f"{k['meta']['total_pagos']} pagos · {k['meta']['total_eventos_embudo']} eventos de embudo",
        f"- **Foco del informe:** {k['meta']['foco']}",
        "",
        "## Comparativa de los dos meses",
        "",
        "| Indicador | Octubre (mes 1) | Noviembre (mes 2) | Variación |",
        "|---|---:|---:|---:|",
    ]
    filas = [
        ("Ingresos (CUP)", _fmt(o["ingresos"]), _fmt(n["ingresos"]), f"{d['ingresos']['pct']:+.1f} %"),
        ("Pedidos válidos", _fmt(o["pedidos_validos"]), _fmt(n["pedidos_validos"]), f"{d['pedidos_validos']['pct']:+.1f} %"),
        ("Ticket medio (CUP)", _fmt(o["ticket_valido"]), _fmt(n["ticket_valido"]), f"{d['ticket_valido']['pct']:+.1f} %"),
        ("Tasa de cancelación", f"{o['tasa_cancelacion']:.1f} %", f"{n['tasa_cancelacion']:.1f} %",
         f"{d['tasa_cancelacion']['abs']:+.1f} pp"),
        ("Éxito de pagos", f"{o['pagos']['exito_pct']:.1f} %", f"{n['pagos']['exito_pct']:.1f} %",
         f"{d['pagos_exito']['abs']:+.1f} pp"),
        ("Margen bruto", f"{o['margen_pct']:.1f} %", f"{n['margen_pct']:.1f} %", f"{d['margen_pct']['abs']:+.1f} pp"),
        ("Conversión visita→compra", f"{k['funnel']['oct']['pct_conversion']:.2f} %",
         f"{k['funnel']['nov']['pct_conversion']:.2f} %", f"{d['conversion']['abs']:+.2f} pp"),
        ("Clientes nuevos", _fmt(o["clientes"]["nuevos"]), _fmt(n["clientes"]["nuevos"]),
         f"{d['clientes_nuevos']['pct']:+.1f} %"),
        ("Entregas a tiempo", f"{o['envios']['a_tiempo_pct']:.0f} %", f"{n['envios']['a_tiempo_pct']:.0f} %",
         f"{d['entregas_tiempo']['abs']:+.0f} pp"),
    ]
    for f in filas:
        lineas.append("| " + " | ".join(f) + " |")
    lineas += [
        "",
        "## Cómo cargarlo",
        "",
        "```bash",
        "createdb -U postgres ecommerce_sim_q4_2026",
        "psql -U postgres -d ecommerce_sim_q4_2026 -f 01_ddl.sql",
        "psql -U postgres -d ecommerce_sim_q4_2026 -f 02_seed.sql",
        "psql -U postgres -d ecommerce_sim_q4_2026 -f 03_verificacion.sql",
        "```",
        "",
        "Los datos son **simulados**: no provienen de la base `ecommerce` ni de ventas reales.",
    ]
    return "\n".join(lineas) + "\n"


if __name__ == "__main__":
    main()

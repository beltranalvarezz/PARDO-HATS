"""Modela la gorra PardoHT en Blender y la exporta para la web.

Uso:  blender -b --factory-startup -P herramientas/gorra_blender.py -- 3d/gorra-cruda.glb 3d/gorra.blend
      (después: node herramientas/comprimir-gorra.mjs)

Todo se piensa en las coordenadas de la web (x derecha, y arriba, z hacia la visera; radio de la copa = 1)
y se pasa a Blender al crear cada malla. El pelo no va aquí: lo planta intro3d.js sobre "frente", "visera" y
"boton", siguiendo la dirección y el largo guardados en los atributos _COMB y _LARGO.
"""
import math
import sys

import bpy
import bmesh
from mathutils import Vector, noise

SALIDA, BLEND = sys.argv[sys.argv.index("--") + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
V, rad = Vector, math.radians
suave = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (x - a) / (b - a))))
gauss = lambda x, s: math.exp(-(x / s) ** 2)

FRENTE = (15, 165)                       # vuelta (grados) que ocupa el frontal de pelo; 90 = centro
COSTURAS = [15, 165, 225, 270, 315]      # costuras de los paneles de rejilla
ARCO_AN, ARCO_AL = 17.5, 20              # apertura del snapback: medio ancho y alto, en grados


# ---------- Superficie de la copa ----------
def copa(phi, th, off=0.0, detalle=True):
    """Punto de la copa: phi = vuelta, th = 0 arriba y 90 en la base; off = separación hacia fuera."""
    f, t = rad(phi), rad(th)
    r = 1.0
    if detalle:
        p = phi % 360
        if FRENTE[0] < p < FRENTE[1]:
            r -= 0.022 * gauss(p - 90, 2.6) * suave(2, 12, th) * (1 - suave(34, 58, th))   # costura central
            r += 0.020 * math.sin(math.pi * (p - 15) / 150) ** 0.5 * suave(10, 40, th) * (1 - suave(70, 90, th))
        else:
            q = p if p >= 165 else p + 360
            for a, b in ((165, 225), (225, 270), (270, 315), (315, 375)):
                if a <= q <= b:  # la rejilla queda tensa entre costura y costura
                    r -= 0.014 * math.sin(math.pi * (q - a) / (b - a)) * suave(8, 45, th) * (1 - 0.6 * suave(70, 90, th))
        d = V((math.cos(f) * math.sin(t), math.cos(t), math.sin(f) * math.sin(t)))
        r += 0.006 * noise.noise(d * 2.7) * suave(0, 20, th) * (1 - suave(75, 90, th))
    r += off
    x, y, z = -math.cos(f) * math.sin(t), math.cos(t), math.sin(f) * math.sin(t)
    medio = y * (1 - y)
    return V((x * (1 + 0.12 * medio) * r * 0.97,
              max(0, y) ** 0.8 * (1 + 0.1 * z) * r * 1.12,
              z * (1 + 0.4 * max(0, z) * medio) * r * 1.08))


def normal_copa(phi, th):
    th = min(89.5, max(0.8, th))
    a = copa(phi + 0.4, th) - copa(phi - 0.4, th)
    b = copa(phi, th + 0.4) - copa(phi, th - 0.4)
    n = b.cross(a).normalized()
    c = copa(phi, th)
    return n if n.dot(V((c.x, c.y * 0.5, c.z))) > 0 else -n


# ---------- Utilidades de malla ----------
OBJ = {}


def malla(nombre, vs, caras, uvs=None, comb=None, liso=True, angulo=None):
    me = bpy.data.meshes.new(nombre)
    me.from_pydata([(v[0], -v[2], v[1]) for v in vs], [], caras)
    me.validate()
    if uvs:
        capa = me.uv_layers.new(name="UVMap")
        for l in me.loops:
            u, v = uvs[l.vertex_index]
            capa.data[l.index].uv = u, 1 - v   # el formato glTF invierte la vertical; así llega derecha a la web
    if comb:  # hacia dónde cae el pelo (coordenadas de la web) y largo
        # como vector y número sueltos: si fuera un color, el exportador recortaría los valores negativos
        at, la = me.attributes.new("_COMB", "FLOAT_VECTOR", "POINT"), me.attributes.new("_LARGO", "FLOAT", "POINT")
        for i, c in enumerate(comb):
            at.data[i].vector, la.data[i].value = c[:3], c[3]
    if liso:
        me.shade_smooth()
        if angulo:
            me.set_sharp_from_angle(angle=rad(angulo))
    ob = bpy.data.objects.new(nombre, me)
    bpy.context.scene.collection.objects.link(ob)
    OBJ[nombre] = ob
    return ob


def rejilla_uv(nu, nv, punto, uv, cerrado=False, comb=None, invertir=False):
    vs, uvs, cs, cb = [], [], [], []
    for j in range(nv + 1):
        for i in range(nu + 1):
            u, v = i / nu, j / nv
            vs.append(punto(u, v)); uvs.append(uv(u, v))
            if comb:
                cb.append(comb(u, v))
    for j in range(nv):
        for i in range(nu):
            a = j * (nu + 1) + i
            c = (a, a + 1, a + nu + 2, a + nu + 1)
            cs.append(c[::-1] if invertir else c)
    return vs, cs, uvs, cb


class Suma:
    """Junta varias piezas en una sola malla."""
    def __init__(self): self.v, self.c, self.u = [], [], []
    def mas(self, v, c, u):
        k = len(self.v); self.v += v; self.u += u; self.c += [tuple(i + k for i in f) for f in c]
    def hacer(self, nombre, **k): return malla(nombre, self.v, self.c, self.u, **k)


def cinta(camino, ancho, off, pasos, perfil=5, grueso=0.0, dentro=False, repite=1.0, canto=0.006):
    """Tira pegada a la copa a lo largo de camino(t) -> (phi, th)."""
    vs, uvs, cs = [], [], []
    pts = [camino(i / pasos) for i in range(pasos + 1)]
    largo = 0
    for i, (p, t) in enumerate(pts):
        c = copa(p, t)
        a, b = pts[max(0, i - 1)], pts[min(pasos, i + 1)]
        tan = (copa(*b) - copa(*a)).normalized()
        n = normal_copa(p, t)
        lado = tan.cross(n).normalized()
        if i:
            largo += (c - copa(*pts[i - 1])).length
        an = ancho(i / pasos) if callable(ancho) else ancho
        for k in range(perfil + 1):
            s = k / perfil * 2 - 1
            alto = off + (grueso * (1 - abs(s) ** 6)) * (-1 if dentro else 1) - (0 if grueso else canto * s ** 6 * (-1 if dentro else 1))
            vs.append(c + lado * (s * an / 2) + n * alto)
            uvs.append((largo * repite, k / perfil))
    for i in range(pasos):
        for k in range(perfil):
            a = i * (perfil + 1) + k
            f = (a, a + 1, a + perfil + 2, a + perfil + 1)
            cs.append(f[::-1] if dentro else f)
    return vs, cs, uvs


def capsula(a, b, n, r):
    """Una puntada: cilindro corto con las puntas hundidas en la tela."""
    d = b - a; t = d.normalized(); s = t.cross(n).normalized()
    vs, cs, L = [], [], 6
    for q, h, k in ((0, -0.6, 0.55), (0.18, 0.45, 1), (0.82, 0.45, 1), (1, -0.6, 0.55)):
        c = a + d * q + n * (r * h)
        for i in range(L):
            g = i / L * math.tau
            vs.append(c + (s * math.cos(g) + n * math.sin(g)) * r * k)
    for j in range(3):
        for i in range(L):
            cs.append((j * L + i, j * L + (i + 1) % L, (j + 1) * L + (i + 1) % L, (j + 1) * L + i))
    return vs, cs, [(0, 0)] * len(vs)


PUNT = Suma()


def pespunte(puntos, r=0.0042, largo=0.026, hueco=0.012):
    """Fila de puntadas sobre una lista de (punto, normal)."""
    acum = [0]
    for i in range(1, len(puntos)):
        acum.append(acum[-1] + (puntos[i][0] - puntos[i - 1][0]).length)
    def en(d):
        i = 1
        while i < len(acum) - 1 and acum[i] < d: i += 1
        k = (d - acum[i - 1]) / max(1e-6, acum[i] - acum[i - 1])
        return puntos[i - 1][0].lerp(puntos[i][0], k), puntos[i - 1][1].lerp(puntos[i][1], k).normalized()
    d = hueco
    while d + largo < acum[-1]:
        (a, n), (b, _) = en(d), en(d + largo)
        PUNT.mas(*capsula(a, b, n, r)); d += largo + hueco


def fila(camino, lado, off, pasos=90, dentro=False):
    pts, r = [camino(i / pasos) for i in range(pasos + 1)], []
    for i, (p, t) in enumerate(pts):
        tan = (copa(*pts[min(pasos, i + 1)]) - copa(*pts[max(0, i - 1)])).normalized()
        n = normal_copa(p, t)
        r.append((copa(p, t) + tan.cross(n).normalized() * lado + n * off, -n if dentro else n))
    return r


# ---------- Frontal ----------
def comb_frente(u, v):
    phi, th = 15 + 150 * u, max(1.5, 90 * v)
    abajo = (copa(phi, min(90, th + 1)) - copa(phi, th - 1)).normalized()
    lado = (copa(phi + 1, th) - copa(phi - 1, th)).normalized()
    # cae hacia abajo y se abre a los lados desde la costura central
    d = (abajo + lado * (0.30 * math.tanh((phi - 90) / 14) * (1 - suave(20, 75, th)) + 0.10 * math.sin(phi * 0.09 + th * 0.05))).normalized()
    # junto a la visera el pelo se dobla hacia fuera, para no atravesarla
    k = suave(77, 89, th)
    d = (d * (1 - 0.72 * k) + normal_copa(phi, th) * 0.8 * k).normalized()
    borde = (suave(0, 5, min(phi - 15, 165 - phi)) * 0.45 + 0.55) * (1 - 0.35 * k)
    largo = borde * (0.72 + 0.28 * suave(0, 5, abs(phi - 90) + 40 * suave(34, 58, th)))
    return (*d, largo)


vs, cs, uv, cb = rejilla_uv(220, 130, lambda u, v: copa(15 + 150 * u, 90 * v), lambda u, v: (u, 1 - v), comb=comb_frente)
malla("frente", vs, cs, uv, cb)
vs, cs, uv, _ = rejilla_uv(90, 50, lambda u, v: copa(15 + 150 * u, 90 * v, -0.012), lambda u, v: (u * 2.6, v * 1.6), invertir=True)
malla("forro", vs, cs, uv)


# ---------- Rejilla ----------
def th_max(phi):
    s = abs((phi - 270) / ARCO_AN)
    return 89.3 if s >= 1 else 89.3 - ARCO_AL * (1 - s ** 3.2) ** (1 / 3.2)


def columnas():
    c = set(range(165, 376, 2)) | {270 + k * ARCO_AN * math.sin(math.pi / 2 * i / 26) for i in range(27) for k in (-1, 1)}
    return sorted(c)


PANELES = [(165, 225), (225, 270), (270, 315), (315, 375)]


def panel(cols, t0, t1, filas, off, du=0.0):
    """La trama se mide en unidades de la gorra: los agujeros son iguales arriba y abajo, como tela cortada."""
    s = Suma()
    for a, b in PANELES:
        cc, medio = [p for p in cols if a <= p <= b], (a + b) / 2
        n = len(cc)
        if n < 2:
            continue
        vs, uvs, cs = [], [], []
        for j in range(filas + 1):
            for p in cc:
                t = t0(p) + (t1(p) - t0(p)) * j / filas
                vs.append(copa(p, t, off))
                uvs.append((rad(p - medio) * math.sin(rad(t)) + du, rad(t) * 1.06 + du * 0.6))
        for j in range(filas):
            for i in range(n - 1):
                k = j * n + i
                cs.append((k, k + 1, k + n + 1, k + n))
        s.mas(vs, cs, uvs)
    return s.v, s.c, s.u


C = columnas()
malla("rejilla", *panel(C, lambda p: 0.6, th_max, 70, 0))
# Bajo doblado: la rejilla va doble en la base
b = Suma()
for lado in ([p for p in C if p <= 270 - ARCO_AN], [p for p in C if p >= 270 + ARCO_AN]):
    b.mas(*panel(lado, lambda p: 80.5, lambda p: 89.3, 6, 0.009, du=0.011))
b.hacer("rejilla_doble")

# Costuras: tira doblada de la misma rejilla, con dos pespuntes
s = Suma()
for phi in COSTURAS:
    fin = th_max(phi) - (0.5 if phi == 270 else 0)
    ini = 1.5
    camino = lambda t, phi=phi, fin=fin: (phi, ini + (fin - ini) * t)
    ancho = lambda t: 0.052 + 0.034 * suave(0, 0.35, t)
    desp = {15: 1.6, 165: -1.6}.get(phi, 0)   # junto al pelo, la tira va por el lado de la rejilla
    cam = lambda t, c=camino, d=desp: (c(t)[0] - d * suave(0, 0.3, t), c(t)[1])
    s.mas(*cinta(cam, ancho, 0.006, 70, 6, grueso=0.007))
    for l in (-0.024, 0.024):
        pespunte(fila(lambda t, c=cam: c(0.12 + 0.86 * t), l, 0.0135))
s.hacer("costuras")

# Ribete de tela del arco y del bajo trasero
r = Suma()
arco = lambda t: (270 - ARCO_AN * math.cos(math.pi * t), th_max(270 - ARCO_AN * math.cos(math.pi * t) * 0.99999))
r.mas(*cinta(arco, 0.055, 0.004, 90, 8, grueso=0.009))
r.mas(*cinta(arco, 0.055, -0.004, 90, 8, grueso=0.009, dentro=True))
pespunte(fila(arco, 0.013, 0.0128, 120)); pespunte(fila(arco, -0.013, 0.0128, 120))
for a, bb in ((165, 270 - ARCO_AN), (270 + ARCO_AN, 375)):
    cam = lambda t, a=a, bb=bb: (a + (bb - a) * t, 89.2)
    r.mas(*cinta(cam, 0.030, 0.011, 60, 6, grueso=0.006))
    pespunte(fila(lambda t, a=a, bb=bb: (a + (bb - a) * t, 81.2), 0, 0.0125))
r.hacer("ribetes")

# ---------- Por dentro: cintas «faith in me», badana y remache ----------
c = Suma()
for k, phi in enumerate([90, 15, 165, 225, 315, 270]):
    fin = th_max(phi) - (2 if phi == 270 else 1)
    cam = lambda t, phi=phi, fin=fin: (phi, 1.4 + (fin - 1.4) * t)
    c.mas(*cinta(cam, 0.082, -0.019 - 0.0012 * k, 60, 6, grueso=0.003, dentro=True, repite=1 / 0.42))
    for l in (-0.036, 0.036):
        pespunte(fila(lambda t, cc=cam: cc(0.06 + 0.93 * t), l, -0.0228 - 0.0012 * k, dentro=True), r=0.0026, largo=0.018, hueco=0.012)
c.hacer("cintas")


def p_badana(u, v):
    phi = 270 + ARCO_AN + (360 - 2 * ARCO_AN) * u
    y = 0.135 * v - 0.004
    base = copa(phi, 90)
    fuera = V((base.x, 0, base.z)).normalized()
    hueco = 0.016 + 0.011 * math.sin(math.pi * min(1, v * 1.02)) ** 0.6 + 0.0035 * noise.noise(V((phi * 0.12, v * 2, 0)))
    return V((base.x, y, base.z)) - fuera * hueco


vs, cs, uv, _ = rejilla_uv(220, 10, p_badana, lambda u, v: (u * 16, v * 0.36), invertir=True)
malla("badana", vs, cs, uv)
for v in (0.10, 0.90):
    ff = []
    for i in range(260):
        p = p_badana(i / 259, v); ff.append((p - V((p.x, 0, p.z)).normalized() * 0.002, -V((p.x, 0, p.z)).normalized()))
    pespunte(ff, r=0.003, largo=0.022, hueco=0.012)


def torno(perfil, n, centro):
    vs, cs, uvs = [], [], []
    for r_, y in perfil:
        for i in range(n):
            g = i / n * math.tau; vs.append(centro + V((r_ * math.cos(g), y, r_ * math.sin(g)))); uvs.append((i / n, y))
    for j in range(len(perfil) - 1):
        for i in range(n):
            cs.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
    return vs, cs, uvs


TOPE = copa(90, 0)
malla("remache", *torno([(0.0001, -0.056), (0.012, -0.0552), (0.021, -0.052), (0.027, -0.047), (0.029, -0.042),
                          (0.031, -0.0405), (0.041, -0.040), (0.0435, -0.037), (0.0435, -0.030), (0.03, -0.026)], 40, TOPE), angulo=40)

# ---------- Borla ----------
def p_boton(u, v):
    g, t = u * math.tau, v * math.pi * 0.52
    return TOPE + V((math.cos(g) * math.sin(t) * 0.075, 0.012 + math.cos(t) * 0.072, math.sin(g) * math.sin(t) * 0.075))


def comb_boton(u, v):
    g = u * math.tau + 0.5
    return (*V((math.cos(g), 0.5 - 0.62 * v, math.sin(g))).normalized(), 0.55)


vs, cs, uv, cb = rejilla_uv(32, 14, p_boton, lambda u, v: (u, v), comb=comb_boton)
malla("boton", vs, cs, uv, cb)

# ---------- Visera ----------
GROSOR = 0.05


def visera(s, t, h=0.0):
    a = s * 1.25
    largo = 0.85 * max(0, math.cos(a * 1.245)) ** 0.78
    x = math.sin(a) * 0.97 * (1 + largo * t * 0.24)
    z = math.cos(a) * 1.08 + largo * t
    y = -(0.10 + 0.44 * x * x) * t * (largo / 0.85) - 0.05 * t * t * (largo / 0.85)
    return V((x, y + h, z))


def n_visera(s, t):
    e = 0.004; s = max(-0.985, min(0.985, s)); t = max(0.01, min(0.99, t))
    n = (visera(s, t + e) - visera(s, t - e)).cross(visera(s + e, t) - visera(s - e, t))
    n.normalize()
    return n if n.y > 0 else -n


def p_vis(u, v):
    """v: 0 junto a la copa, 0,86 al llegar al canto y 1 en la mitad del canto redondeado."""
    s = u * 2 - 1
    if v <= 0.86:
        return visera(s, v / 0.86)
    g = (v - 0.86) / 0.14 * math.pi / 2
    n = n_visera(s, 1); p = visera(s, 1)
    fuera = (visera(s, 1) - visera(s, 0.97)); fuera = (fuera - n * fuera.dot(n)).normalized()
    m = GROSOR / 2
    return p - n * m + n * (m * math.cos(g)) + fuera * (m * math.sin(g))


def comb_vis(u, v):
    s = u * 2 - 1; t = min(0.97, max(0.03, v / 0.86))
    d = (visera(s, t + 0.02) - visera(s, t - 0.02)).normalized()
    lat = (visera(min(1, s + 0.02), t) - visera(max(-1, s - 0.02), t)).normalized()
    d = (d + lat * (0.22 * math.sin(s * 5 + t * 3) + 0.25 * s)).normalized()
    if v > 0.86:
        d = (d * (1 - (v - 0.86) / 0.14 * 0.4) - V((0, 0.55, 0)) * ((v - 0.86) / 0.14)).normalized()
    return (*d, 0.62 + 0.38 * suave(0, 0.18, v) - 0.42 * suave(0.72, 1, v))


vs, cs, uv, cb = rejilla_uv(150, 60, p_vis, lambda u, v: (u, v), comb=comb_vis, invertir=True)
malla("visera", vs, cs, uv, cb)


def p_bajo(u, v):
    s = u * 2 - 1
    if v <= 0.86:
        t = v / 0.86
        return visera(s, t) - n_visera(s, t) * GROSOR
    g = (v - 0.86) / 0.14 * math.pi / 2
    n = n_visera(s, 1); fuera = visera(s, 1) - visera(s, 0.97); fuera = (fuera - n * fuera.dot(n)).normalized()
    m = GROSOR / 2
    return visera(s, 1) - n * m - n * (m * math.cos(g)) + fuera * (m * math.sin(g))


vs, cs, uv, _ = rejilla_uv(120, 40, p_bajo, lambda u, v: (u * 5, v * 2))
malla("visera_bajo", vs, cs, uv)
for t in (0.16, 0.32, 0.48, 0.64, 0.80, 0.93):  # filas de pespunte de la visera
    pespunte([(visera(-0.93 + 1.86 * i / 160, t) - n_visera(-0.93 + 1.86 * i / 160, t) * (GROSOR + 0.001), -n_visera(-0.93 + 1.86 * i / 160, t))
              for i in range(161)], r=0.0036)

# ---------- Cierre de plástico ----------
Y_C = 0.085


def tira(a0, a1, r_, punta):
    """Tira curva de sección redondeada; la punta (a1) acaba en semicírculo."""
    sec = []
    A, G, c_ = 0.066, 0.0085, 0.005
    for cx, cy, g0 in ((A - c_, G - c_, 0), (-A + c_, G - c_, 90), (-A + c_, -G + c_, 180), (A - c_, -G + c_, 270)):
        for k in range(5):
            g = rad(g0 + 90 * k / 4); sec.append((cx + c_ * math.cos(g), cy + c_ * math.sin(g)))
    n, m = 90, len(sec)
    vs, cs = [], []
    for i in range(n + 1):
        q = i / n; q = 1 - (1 - q) ** 1.35
        a = a0 + (a1 - a0) * q
        resto = abs(a1 - a)
        e = math.sqrt(max(0.0004, 1 - (1 - min(1, resto / 0.066)) ** 2))
        for h, g in sec:
            R = r_ + g - 0.034 * suave(0.27, 0.32, abs(a))   # los extremos van cosidos por dentro
            vs.append(V((math.sin(a) * R * 0.97, Y_C + h * e, -math.cos(a) * R * 1.08)))
    for i in range(n):
        for k in range(m):
            cs.append((i * m + k, i * m + (k + 1) % m, (i + 1) * m + (k + 1) % m, (i + 1) * m + k))
    cs.append(tuple(range(m))[::-1]); cs.append(tuple(n * m + k for k in range(m)))
    return vs, cs


def cil(a, r_, R0, R1, h, n=28):
    o = V((math.sin(a) * r_ * 0.97, Y_C, -math.cos(a) * r_ * 1.08)); e = V((math.sin(a) / 0.97, 0, -math.cos(a) / 1.08)).normalized()
    t = V((0, 1, 0)).cross(e)
    vs, cs = [], []
    aros = [(R0, -h / 2), (R0 + (R1 - R0) * 0.5, h * 0.2), (R1, h / 2 - 0.003), (R1 - 0.003, h / 2)]
    for r2, z in aros:
        for i in range(n):
            g = i / n * math.tau; vs.append(o + e * z + (t * math.cos(g) + V((0, 1, 0)) * math.sin(g)) * r2)
    for j in range(len(aros) - 1):
        for i in range(n):
            cs.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
    cs.append(tuple(range(n))[::-1]); cs.append(tuple((len(aros) - 1) * n + i for i in range(n)))
    return vs, cs


def normales(ob):
    bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(ob.data); bm.free()


fuera = malla("cierre", *tira(-0.42, 0.135, 1.006, True)); normales(fuera)
dentro = malla("cierre_b", *tira(0.42, -0.20, 0.984, True)); normales(dentro)
AG = [-0.255, -0.165, -0.075, 0.015, 0.09]
corte = Suma()
for a in AG:
    v_, c_ = cil(a, 1.006, 0.0185, 0.0185, 0.08); corte.mas(v_, c_, [(0, 0)] * len(v_))
cc = corte.hacer("corte"); normales(cc)
m = fuera.modifiers.new("agujeros", "BOOLEAN"); m.operation = "DIFFERENCE"; m.solver = "EXACT"; m.object = cc
dep = bpy.context.evaluated_depsgraph_get()
nueva = bpy.data.meshes.new_from_object(fuera.evaluated_get(dep)); fuera.modifiers.clear(); fuera.data = nueva
bpy.data.objects.remove(cc); OBJ.pop("corte")
piv = Suma()
for a in (0.015, 0.09, 0.165, 0.24, -0.075):
    v_, c_ = cil(a, 1.000, 0.0172, 0.0150, 0.034); piv.mas(v_, c_, [(0, 0)] * len(v_))
normales(piv.hacer("pivotes"))
bpy.ops.object.select_all(action="DESELECT")
for n in ("cierre", "cierre_b", "pivotes"):
    OBJ[n].select_set(True)
bpy.context.view_layer.objects.active = OBJ["cierre"]
bpy.ops.object.join()
for n in ("cierre_b", "pivotes"): OBJ.pop(n)
mc = OBJ["cierre"].data
mc.shade_smooth(); mc.set_sharp_from_angle(angle=rad(38))
# Las caras lisas toman la normal del cilindro: si no, los agujeros dejan vetas en el plástico
ns = [n.vector.copy() for n in mc.corner_normals]
for p in mc.polygons:
    for l in p.loop_indices:
        q = mc.vertices[mc.loops[l].vertex_index].co
        fuera_n = V((q.x / 0.97 ** 2, q.y / 1.08 ** 2, 0)).normalized()
        k = p.normal.dot(fuera_n)
        if abs(k) > 0.97: ns[l] = fuera_n * (1 if k > 0 else -1)
mc.normals_split_custom_set(ns)

PUNT.hacer("puntadas")


# ---------- Parches de bordado (mismas medidas que usan las texturas de intro3d.js) ----------
def parche(nombre, phi, an, th, al, off):
    vs, cs, uv, _ = rejilla_uv(200, 130, lambda u, v: copa(phi - an / 2 + an * u, th - al / 2 + al * v, off), lambda u, v: (u, 1 - v))
    malla(nombre, vs, cs, uv)


parche("bordado_pardo", 344, 60, 70, 36, 0.016)
parche("bordado_logo", 90, 56, 66, 38, 0.003)

# Comprobar que las caras miran hacia donde toca (hacia fuera o, por dentro, hacia el centro)
for n, ob in OBJ.items():
    me = ob.data; s = 0
    for p in me.polygons:
        c = p.center; s += p.area * p.normal.dot(V((c.x, c.y, c.z - 0.25)))
    if n in ("cintas", "badana", "forro"): ok = s < 0
    elif n == "visera_bajo": ok = sum(p.normal.z * p.area for p in me.polygons) < 0
    elif n == "visera": ok = sum(p.normal.z * p.area for p in me.polygons) > 0
    elif n == "remache": ok = sum(p.normal.z * p.area for p in me.polygons) < 0
    elif n == "ribetes": continue
    else: ok = s > 0
    if not ok:
        me.flip_normals(); print("giradas:", n)

# ---------- Sombras de contacto horneadas en los vértices ----------
sc = bpy.context.scene
sc.render.engine = "CYCLES"
pr = bpy.context.preferences.addons["cycles"].preferences
try:
    pr.compute_device_type = "OPTIX"; pr.get_devices()
    for d in pr.devices: d.use = d.type == "OPTIX"
    sc.cycles.device = "GPU"
except Exception as e:
    print("sin GPU:", e)
sc.cycles.samples = 96
sc.world = bpy.data.worlds.new("m"); sc.world.light_settings.distance = 0.45
mat = bpy.data.materials.new("base")
SIN_AO = {"rejilla", "rejilla_doble", "costuras", "bordado_pardo", "bordado_logo", "cierre"}
for n, ob in OBJ.items():
    ob.data.materials.append(mat) if not ob.data.materials else None
    ob.hide_render = n in SIN_AO
for n, ob in OBJ.items():
    if n in SIN_AO: continue
    col = ob.data.color_attributes.new("AO", "BYTE_COLOR", "POINT")
    ob.data.color_attributes.active_color = col
    bpy.ops.object.select_all(action="DESELECT"); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
for ob in OBJ.values(): ob.hide_render = False

bpy.ops.wm.save_as_mainfile(filepath=BLEND)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=SALIDA, export_format="GLB", export_yup=True, export_attributes=True, export_materials="NONE",
                          export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True,
                          export_animations=False)
print("LISTO", {n: len(o.data.vertices) for n, o in OBJ.items()})

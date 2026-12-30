# Kamersensor behuizing v2 - Fusion 360 script
# Bouwt 3 parametrische onderdelen (Voet, Bovenbak, Deksel) in een nieuw ontwerp.
# Alle maten in mm. Pas de parameters hieronder aan en draai het script opnieuw.
#
# Draaien: Utilities > ADD-INS > Scripts and Add-Ins (Shift+S) > "+" naast My Scripts
#          > kies de map Kamersensor_Behuizing > selecteer het script > Run.

import adsk.core, adsk.fusion, traceback, math

# ------------------------------------------------------------------ parameters (mm)
IW, ID, T = 232.0, 110.0, 2.4          # binnenmaat en wanddikte
R_OUT = 10.0                            # hoekradius buitenkant
BASE_TOP = 48.0                         # hoogte voet
TRAY_TOP = 34.0                         # hoogte bovenbak
LID_T, LIP_H, LIP_T, LIP_CLR = 2.5, 4.0, 1.6, 0.25

PSU = dict(x0=11.5, y0=6.0, w=200.6, d=98.6)          # voeding 200 x 98.04 x 41.75 (+0.6 speling), klemmen rechts
GLAND = dict(y=55.0, z=31.0, d=16.2)                   # kabelwartel M16 voor de netkabel, rechter zijwand
BOSSES = [(6.5, 6.5), (IW - 6.5, 6.5), (6.5, 103.5), (IW - 6.5, 103.5)]
BASE_FLOOR = 3.0
INS_R, INS_L = 2.2, 7.0                                 # M3 x 6 x 5 insert (L6, OD5): gat 4.4 mm, 7 mm diep
BOSS_R, STAND_R = 4.5, 5.0                              # standoffs Ø10
COLLAR_R, COLLAR_H = 7.0, 2.5                           # brede voet onderaan de standoffs (Ø14)
TOP_R, TOP_H = 3.6, 1.5                                 # smal contactvlak bovenaan
MAGNETS = [(7.5, 52.0), (IW - 7.5, 52.0), (60.0, 102.5), (190.0, 7.5)]   # dekselschroeven M3 x 8 (geen magneten)
MAG_POST_R, MAG_PAD = 5.0, 3.4                          # paaltjes met insert, nokjes onder het deksel
LID_CB_R, LID_CB_D = 3.25, 3.0                          # verzonken gat in het deksel (kop DIN 912)
RIB = 3.0                                               # dikte verstevigingsribben
POCKET_D = 3.0                                          # holtes in de hoeken voor connectoren van de ledstrip
FOOT_H, FOOT_R = 10.0, 7.0                              # 4 voetjes, vastgeschroefd in de hoekbussen
GROOVE_W, GROOVE_D, GROOVE_IN = 11.0, 1.5, 3.0        # groeven voor de ledstrip onder de bodem
STRIP_FB, STRIP_LR = 200.0, 50.0                       # striplengte voor/achter en links/rechts (stappen van 5 cm)
# lichtband onderaan: 4 lasercut panelen tussen sokkel en voet, ledstrip op de stripdrager erachter
BAND_H = 15.0                                           # lichtband: 4 lasercut panelen 3 mm opaal acryl
PANEL_T, PANEL_IN, SLOT, SLOT_CLR, GROOVE = 3.0, 0.5, 3.0, 0.15, 1.5
PANEL_H = BAND_H + GROOVE - 0.3
COL, STRIP_IN, SOK_PLATE, SOK_RING_T = 12.0, 13.5, 4.0, 3.0
LEDWIRE = dict(x=226.0, y=ID / 2 + 30.0, r=2.5)         # draden strip omhoog (tussen stripdrager en paneel)

PCB_DX = 13.0
PCB_Z = 7.5
PCB_HOLES = [(16.5, 45.0), (95.5, 45.0), (16.5, 6.5), (95.5, 6.5)]
NLED_HOLES = [(112.5, 62.5), (152.5, 62.5), (112.5, 97.5), (152.5, 97.5)]
NLED_Z = 8.5
BUCK = dict(x0=147.6, y0=15.1, w=65.8, d=39.8)              # LM2596 met display 65 x 39 mm (+0.4 speling rondom)
BUCK_Z = 8.5                                                # onderkant printplaatje (6 mm boven de bodem)
BUCK_CLAMP = [(154.5, 13.6, -1), (206.5, 56.4, 1)]          # M3-klem naast de rand, 2 hoeken schuin tegenover elkaar
BUCK_PAD = [(209.5, 19.0), (151.5, 51.0)]                   # steunblokjes onder de andere 2 hoeken
USB = dict(x=33.7, z=20.7, w=13.0, h=9.0)
TEMP_HOLE = dict(x=105.0, z=17.0, d=7.0)                # rond gat voorwand voor de DS18B20 (doorsteken)
HOLE_12V = (IW - 15.0, 96.5, 5.0)
HOLE_LED = (226.0, ID / 2 + 30.0, 4.4)
BH = dict(cx=60.0, cy=78.0, r=15.0, r_in=12.0, straight=2.5, wall=3.0)   # rond vak lichtsensor

OW, OD = IW + 2 * T, ID + 2 * T
CX, CY = IW / 2, ID / 2

# ------------------------------------------------------------------ helpers
app = adsk.core.Application.get()
ui = app.userInterface
LOG = []
NEW = adsk.fusion.FeatureOperations.NewBodyFeatureOperation
JOIN = adsk.fusion.FeatureOperations.JoinFeatureOperation
CUT = adsk.fusion.FeatureOperations.CutFeatureOperation

def VI(mm):
    return adsk.core.ValueInput.createByReal(mm / 10.0)

def P(x, y, z=0.0):
    return adsk.core.Point3D.create(x / 10.0, y / 10.0, z / 10.0)

def plane_offset(comp, base, axis, value):
    """offset construction plane whose origin lies at `value` mm along model axis 0/1/2"""
    if abs(value) < 1e-9:
        return base
    planes = comp.constructionPlanes
    for sign in (1, -1):
        inp = planes.createInput()
        inp.setByOffset(base, VI(sign * value))
        pl = planes.add(inp)
        o = pl.geometry.origin
        got = (o.x, o.y, o.z)[axis] * 10.0
        if abs(got - value) < 1e-3:
            return pl
        pl.deleteMe()
    raise Exception("plane offset failed")

def pxy(comp, z):
    return plane_offset(comp, comp.xYConstructionPlane, 2, z)

def pyz(comp, x):
    return plane_offset(comp, comp.yZConstructionPlane, 0, x)

def pxz(comp, y):
    return plane_offset(comp, comp.xZConstructionPlane, 1, y)

def sk_rect(sk, a, b):
    p1 = sk.modelToSketchSpace(a)
    p2 = sk.modelToSketchSpace(b)
    return sk.sketchCurves.sketchLines.addTwoPointRectangle(p1, p2)

def sk_circle(sk, c, r):
    return sk.sketchCurves.sketchCircles.addByCenterRadius(sk.modelToSketchSpace(c), r / 10.0)

def sk_rrect(sk, x0, y0, x1, y1, r, z):
    """rounded rectangle on a plane parallel to XY"""
    sk_rect(sk, P(x0, y0, z), P(x1, y1, z))
    if r <= 0.01:
        return
    lines = sk.sketchCurves.sketchLines
    arcs = sk.sketchCurves.sketchArcs
    for (cx_, cy_) in [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]:
        c = sk.modelToSketchSpace(P(cx_, cy_, z))
        hit = []
        for i in range(lines.count):
            ln = lines.item(i)
            for end in (ln.startSketchPoint.geometry, ln.endSketchPoint.geometry):
                if end.distanceTo(c) < 1e-6:
                    hit.append(ln)
        if len(hit) == 2:
            m1 = mid(hit[0]); m2 = mid(hit[1])
            arcs.addFillet(hit[0], m1, hit[1], m2, r / 10.0)

def mid(ln):
    a, b = ln.startSketchPoint.geometry, ln.endSketchPoint.geometry
    return adsk.core.Point3D.create((a.x + b.x) / 2, (a.y + b.y) / 2, 0)

def profiles(sk, which="all"):
    col = adsk.core.ObjectCollection.create()
    profs = [sk.profiles.item(i) for i in range(sk.profiles.count)]
    if which == "smallest":
        profs = [min(profs, key=lambda p: p.areaProperties().area)]
    elif which == "ring":       # profiel met een gat (2 lussen)
        profs = [max(profs, key=lambda p: (p.profileLoops.count, p.areaProperties().area))]
    elif which == "largest":
        profs = [max(profs, key=lambda p: p.areaProperties().area)]
    for p in profs:
        col.add(p)
    return col

def extrude(comp, profs, dist, op, symmetric=False, negative=False):
    ext = comp.features.extrudeFeatures
    ei = ext.createInput(profs, op)
    if symmetric:
        ei.setSymmetricExtent(VI(dist), True)
    else:
        d = adsk.fusion.DistanceExtentDefinition.create(VI(dist))
        ei.setOneSideExtent(d, adsk.fusion.ExtentDirections.NegativeExtentDirection if negative
                            else adsk.fusion.ExtentDirections.PositiveExtentDirection)
    return ext.add(ei)

def step(name, fn):
    try:
        fn()
        LOG.append("OK   " + name)
    except Exception:
        LOG.append("FOUT " + name + ": " + traceback.format_exc().splitlines()[-1])

def shell_top(comp, thick):
    body = comp.bRepBodies.item(0)
    top = None
    for i in range(body.faces.count):
        f = body.faces.item(i)
        pl = adsk.core.Plane.cast(f.geometry)
        if pl and abs(pl.normal.z) > 0.99:
            if top is None or f.centroid.z > top.centroid.z:
                top = f
    col = adsk.core.ObjectCollection.create(); col.add(top)
    sf = comp.features.shellFeatures
    si = sf.createInput(col, False)
    si.insideThickness = VI(thick)
    sf.add(si)

def new_comp(name, z):
    m = adsk.core.Matrix3D.create()
    m.translation = adsk.core.Vector3D.create(0, 0, z / 10.0)
    occ = design.rootComponent.occurrences.addNewComponent(m)
    occ.component.name = name
    return occ.component

def outline(sk, inset, r, z):
    sk_rrect(sk, -T + inset, -T + inset, IW + T - inset, ID + T - inset, r, z)

# ------------------------------------------------------------------ Voet (voeding)
def grooves():
    a, w = -T + GROOVE_IN, GROOVE_W
    cx, cy = IW / 2, ID / 2
    lf, ls = (STRIP_FB + 4) / 2, (STRIP_LR + 4) / 2
    return [(cx - lf, cx + lf, a, a + w), (cx - lf, cx + lf, ID + T - GROOVE_IN - w, ID + T - GROOVE_IN),
            (a, a + w, cy - ls, cy + ls), (IW + T - GROOVE_IN - w, IW + T - GROOVE_IN, cy - ls, cy + ls)]

def pocket_rects(bx, by):
    sx = 1 if bx < IW / 2 else -1
    sy = 1 if by < ID / 2 else -1
    ox, oy = (-T if sx > 0 else IW + T), (-T if sy > 0 else ID + T)
    X = lambda v: ox + sx * v
    Y = lambda v: oy + sy * v
    return [(X(15.5), Y(GROOVE_IN), X(32.0), Y(32.0)), (X(GROOVE_IN), Y(17.5), X(32.0), Y(32.0))]

def build_base(c):
    def shape():
        s0 = c.sketches.add(pxy(c, 0)); outline(s0, 0, R_OUT, 0)
        extrude(c, profiles(s0), BASE_TOP, NEW)
        s1 = c.sketches.add(pxy(c, BASE_FLOOR))
        sk_rrect(s1, 0, 0, IW, ID, R_OUT - T, BASE_FLOOR)
        extrude(c, profiles(s1), BASE_TOP - BASE_FLOOR, CUT)
    step("Voet: vorm", shape)

    def guides():
        sk = c.sketches.add(pxy(c, BASE_FLOOR))
        p, t, leg = PSU, 1.6, 12.0
        for (gx, gy, sx, sy) in [(p["x0"], p["y0"], 1, 1), (p["x0"] + p["w"], p["y0"], -1, 1),
                                 (p["x0"], p["y0"] + p["d"], 1, -1), (p["x0"] + p["w"], p["y0"] + p["d"], -1, -1)]:
            sk_rect(sk, P(gx - sx * t, gy - sy * t, BASE_FLOOR), P(gx + sx * leg, gy, BASE_FLOOR))
            sk_rect(sk, P(gx - sx * t, gy, BASE_FLOOR), P(gx, gy + sy * leg, BASE_FLOOR))
        extrude(c, profiles(sk), 8.0, JOIN)
    step("Voet: geleiders voeding", guides)

    def bosses():
        sk = c.sketches.add(pxy(c, BASE_FLOOR))
        for bx, by in BOSSES:
            sk_circle(sk, P(bx, by, BASE_FLOOR), BOSS_R)
        extrude(c, profiles(sk), BASE_TOP - BASE_FLOOR, JOIN)
        skr = c.sketches.add(pxy(c, BASE_FLOOR))         # ribben naar beide wanden, volle hoogte
        for bx, by in BOSSES:
            wx = -1.0 if bx < IW / 2 else IW + 1.0
            wy = -1.0 if by < ID / 2 else ID + 1.0
            sk_rect(skr, P(min(bx, wx), by - RIB / 2, BASE_FLOOR), P(max(bx, wx), by + RIB / 2, BASE_FLOOR))
            sk_rect(skr, P(bx - RIB / 2, min(by, wy), BASE_FLOOR), P(bx + RIB / 2, max(by, wy), BASE_FLOOR))
        extrude(c, profiles(skr), BASE_TOP - BASE_FLOOR, JOIN)
        sk2 = c.sketches.add(pxy(c, BASE_TOP))
        for bx, by in BOSSES:
            sk_circle(sk2, P(bx, by, BASE_TOP), INS_R)
        extrude(c, profiles(sk2), INS_L, CUT, negative=True)
        sk3 = c.sketches.add(pxy(c, 0))
        for bx, by in BOSSES:
            sk_circle(sk3, P(bx, by, 0), INS_R)
        extrude(c, profiles(sk3), INS_L, CUT)
    step("Voet: schroefbussen met inserts", bosses)

    def gland():
        x = IW + T / 2
        sk = c.sketches.add(pyz(c, x))
        sk_circle(sk, P(x, GLAND["y"], GLAND["z"]), GLAND["d"] / 2)
        extrude(c, profiles(sk), 2 * T + 2, CUT, symmetric=True)
    step("Voet: gat kabelwartel netkabel", gland)

    def strip():
        sk2 = c.sketches.add(pxy(c, 0))
        sk_circle(sk2, P(LEDWIRE["x"], LEDWIRE["y"], 0), LEDWIRE["r"])
        extrude(c, profiles(sk2), BASE_FLOOR + 1, CUT)
    step("Voet: draadgat ledstrip", strip)

    def vents():
        for y in (-T / 2, ID + T / 2):
            sk = c.sketches.add(pxz(c, y))
            x = 30.0
            while x < 200:
                sk_rect(sk, P(x - 1, y, 22), P(x + 1, y, 42)); x += 6
            extrude(c, profiles(sk), 2 * T + 2, CUT, symmetric=True)
    step("Voet: ventilatie", vents)

# ------------------------------------------------------------------ Lichtrand en sokkel (verlichte rand)
def panel_boxes():
    yi0, yi1 = -T + PANEL_IN, -T + PANEL_IN + PANEL_T
    xa, xb = -T + R_OUT - SLOT, IW + T - R_OUT + SLOT
    ya, yb = -T + R_OUT - SLOT, ID + T - R_OUT + SLOT
    return [(xa, xb, yi0, yi1), (xa, xb, ID - yi1, ID - yi0), (yi0, yi1, ya, yb), (IW - yi1, IW - yi0, ya, yb)]

def build_panelen(c):
    def pan():
        sk = c.sketches.add(pxy(c, 0))
        for x0, x1, y0, y1 in panel_boxes():
            sk_rect(sk, P(x0, y0, 0), P(x1, y1, 0))
        extrude(c, profiles(sk), PANEL_H, NEW)
    step("Lichtband: 4 panelen (lasercut)", pan)

def build_sokkel(c):
    zt = SOK_PLATE + BAND_H
    def plate():
        s0 = c.sketches.add(pxy(c, 0)); outline(s0, 0, R_OUT, 0)
        extrude(c, profiles(s0), SOK_PLATE, NEW)
    step("Sokkel: bodemplaat", plate)

    def columns():
        s1 = c.sketches.add(pxy(c, SOK_PLATE)); outline(s1, 0, R_OUT, SOK_PLATE)
        extrude(c, profiles(s1), BAND_H, JOIN)
        s2 = c.sketches.add(pxy(c, zt))
        sk_rect(s2, P(-T + COL, -T - 1, zt), P(IW + T - COL, ID + T + 1, zt))
        sk_rect(s2, P(-T - 1, -T + COL, zt), P(IW + T + 1, ID + T - COL, zt))
        extrude(c, profiles(s2), BAND_H, CUT, negative=True)
    step("Sokkel: 4 hoekzuilen", columns)

    def ring():
        s3 = c.sketches.add(pxy(c, SOK_PLATE))
        outline(s3, STRIP_IN, 5.0, SOK_PLATE)
        outline(s3, STRIP_IN + SOK_RING_T, 2.0, SOK_PLATE)
        extrude(c, profiles(s3, "ring"), BAND_H, JOIN)
        s4 = c.sketches.add(pxy(c, SOK_PLATE))
        for x in (CX - 40, CX + 40):
            sk_rect(s4, P(x - 1.5, -T + STRIP_IN + 1, SOK_PLATE), P(x + 1.5, ID + T - STRIP_IN - 1, SOK_PLATE))
        extrude(c, profiles(s4), BAND_H, JOIN)
    step("Sokkel: stripdrager en ribben", ring)

    def slots():
        s5 = c.sketches.add(pxy(c, SOK_PLATE - GROOVE))
        z, k = SOK_PLATE - GROOVE, SLOT_CLR
        for x0, x1, y0, y1 in panel_boxes():
            if x1 - x0 > y1 - y0:
                x0, x1 = x0 - 0.3 - k, x1 + 0.3 + k
                y0, y1 = (-T - 1, y1 + k) if y0 < CY else (y0 - k, ID + T + 1)
            else:
                y0, y1 = y0 - 0.3 - k, y1 + 0.3 + k
                x0, x1 = (-T - 1, x1 + k) if x0 < CX else (x0 - k, IW + T + 1)
            sk_rect(s5, P(x0, y0, z), P(x1, y1, z))
        extrude(c, profiles(s5), BAND_H + GROOVE + 1, CUT)
    step("Sokkel: sleuven en groef voor de panelen", slots)

    def holes():
        s6 = c.sketches.add(pxy(c, 0))
        for bx, by in BOSSES:
            sk_circle(s6, P(bx, by, 0), 1.7)
        extrude(c, profiles(s6), zt, CUT)
        s7 = c.sketches.add(pxy(c, 0))
        for bx, by in BOSSES:
            sk_circle(s7, P(bx, by, 0), FOOT_R + 0.2)
        extrude(c, profiles(s7), 1.0, CUT)
    step("Sokkel: boutgaten en kuiltjes voor de voetjes", holes)

def build_feet(c):
    def feet():
        s0 = c.sketches.add(pxy(c, 0))
        for bx, by in BOSSES:
            sk_circle(s0, P(bx, by, 0), FOOT_R)
        extrude(c, profiles(s0), FOOT_H, NEW)
        s1 = c.sketches.add(pxy(c, 0))
        for bx, by in BOSSES:
            sk_circle(s1, P(bx, by, 0), 1.7)
        extrude(c, profiles(s1), FOOT_H, CUT)
        s2 = c.sketches.add(pxy(c, 0))
        for bx, by in BOSSES:
            sk_circle(s2, P(bx, by, 0), 3.3)
        extrude(c, profiles(s2), 4.0, CUT)
    step("Voetjes (4x, M3 x 30)", feet)

# ------------------------------------------------------------------ Bovenbak (elektronica)
def build_tray(c):
    def shape():
        s0 = c.sketches.add(pxy(c, 0)); outline(s0, 0, R_OUT, 0)
        extrude(c, profiles(s0), TRAY_TOP, NEW)
    step("Bovenbak: vorm", shape)
    step("Bovenbak: uithollen", lambda: shell_top(c, T))

    def layer(holes, r, z0, z1):
        sk = c.sketches.add(pxy(c, z0))
        for hx, hy in holes:
            sk_circle(sk, P(hx, hy, z0), r)
        extrude(c, profiles(sk), z1 - z0, JOIN)

    def standoffs():
        allh = PCB_HOLES + NLED_HOLES + MAGNETS
        layer(allh, COLLAR_R, T, T + COLLAR_H)                       # brede voet
        for holes, top in ((PCB_HOLES, PCB_Z), (NLED_HOLES, NLED_Z)):
            layer(holes, STAND_R, T, top - TOP_H)                    # dikke schacht
            layer(holes, TOP_R, top - TOP_H, top)                    # contactvlak
        mtop = TRAY_TOP - MAG_PAD
        layer(MAGNETS, MAG_POST_R, T, mtop)                          # schroefpaaltjes deksel
        skr = c.sketches.add(pxy(c, T))                              # rib naar de dichtstbijzijnde wand
        for hx, hy in MAGNETS:
            if hx < 10 or hx > IW - 10:
                wx = -1.0 if hx < IW / 2 else IW + 1.0
                sk_rect(skr, P(min(hx, wx), hy - RIB / 2, T), P(max(hx, wx), hy + RIB / 2, T))
            else:
                wy = -1.0 if hy < ID / 2 else ID + 1.0
                sk_rect(skr, P(hx - RIB / 2, min(hy, wy), T), P(hx + RIB / 2, max(hy, wy), T))
        extrude(c, profiles(skr), TRAY_TOP - LIP_H - 1.0 - T, JOIN)   # onder de rand van het deksel
        for holes, top in ((PCB_HOLES, PCB_Z), (NLED_HOLES, NLED_Z)):
            sk2 = c.sketches.add(pxy(c, top))
            for hx, hy in holes:
                sk_circle(sk2, P(hx, hy, top), INS_R)
            extrude(c, profiles(sk2), INS_L, CUT, negative=True)
        skm = c.sketches.add(pxy(c, mtop))                           # gat voor insert
        for hx, hy in MAGNETS:
            sk_circle(skm, P(hx, hy, mtop), INS_R)
        extrude(c, profiles(skm), INS_L, CUT, negative=True)
        skn = c.sketches.add(pxy(c, TRAY_TOP))                       # vingergreep voorwand
        sk_rect(skn, P(CX - 12, -T - 1, TRAY_TOP), P(CX + 12, 0.1, TRAY_TOP))
        extrude(c, profiles(skn), 2.5, CUT, negative=True)
        sk3 = c.sketches.add(pxy(c, PCB_Z))                          # vrije ruimte soldeerpunten J1
        sk_rect(sk3, P(PCB_DX + 1, 8.7, PCB_Z), P(PCB_DX + 5, 12.5, PCB_Z))
        extrude(c, profiles(sk3), TOP_H, CUT, negative=True)
    step("Bovenbak: standoffs met inserts (print, NLED, deksel)", standoffs)

    def guides():
        sk = c.sketches.add(pxy(c, T))
        b, t, leg = BUCK, 1.6, 6.0
        for (gx, gy, sx, sy) in [(b["x0"], b["y0"], 1, 1), (b["x0"] + b["w"], b["y0"], -1, 1),
                                 (b["x0"], b["y0"] + b["d"], 1, -1), (b["x0"] + b["w"], b["y0"] + b["d"], -1, -1)]:
            if not any(abs(gx - hx) < 9 and abs(gy - hy) < 6 for hx, hy, _ in BUCK_CLAMP):
                sk_rect(sk, P(gx - sx * t, gy - sy * t, T), P(gx + sx * leg, gy, T))
            sk_rect(sk, P(gx - sx * t, gy, T), P(gx, gy + sy * leg, T))
        extrude(c, profiles(sk), BUCK_Z + 2.5 - T, JOIN)
        layer(BUCK_PAD, 3.5, T, BUCK_Z)                              # steunblokjes
        layer([(hx, hy) for hx, hy, _ in BUCK_CLAMP], 4.6, T, BUCK_Z)
        for hx, hy, sy in BUCK_CLAMP:                                # randje naast het printplaatje
            edge = b["y0"] if sy < 0 else b["y0"] + b["d"]
            s2 = c.sketches.add(pxy(c, BUCK_Z))
            sk_rect(s2, P(hx - 4, min(edge, edge + sy * 3.2), BUCK_Z), P(hx + 4, max(edge, edge + sy * 3.2), BUCK_Z))
            extrude(c, profiles(s2), 1.6, JOIN)
        s3 = c.sketches.add(pxy(c, BUCK_Z + 1.6))                    # vrije ruimte rond de insert
        for hx, hy, _ in BUCK_CLAMP:
            sk_circle(s3, P(hx, hy, BUCK_Z + 1.6), 2.9)
        extrude(c, profiles(s3), 1.6, CUT, negative=True)
        s4 = c.sketches.add(pxy(c, BUCK_Z))
        for hx, hy, _ in BUCK_CLAMP:
            sk_circle(s4, P(hx, hy, BUCK_Z), INS_R)
        extrude(c, profiles(s4), INS_L, CUT, negative=True)
    step("Bovenbak: geleiders buckconverter", guides)

    def floorholes():
        sk = c.sketches.add(pxy(c, 0))
        for bx, by in BOSSES:
            sk_circle(sk, P(bx, by, 0), 1.75)
        for hx, hy, r in (HOLE_12V, HOLE_LED):
            sk_circle(sk, P(hx, hy, 0), r)
        extrude(c, profiles(sk), T + 1, CUT)
    step("Bovenbak: gaten in bodem", floorholes)

    def front():
        y = -T / 2
        sk = c.sketches.add(pxz(c, y))
        sk_rect(sk, P(USB["x"] - USB["w"] / 2, y, USB["z"] - USB["h"] / 2), P(USB["x"] + USB["w"] / 2, y, USB["z"] + USB["h"] / 2))
        x = 62.0
        while x < 98:
            sk_rect(sk, P(x - 0.9, y, 8), P(x + 0.9, y, 20)); x += 4
        x = 164.0                                                    # voor de buckconverter
        while x < 186:
            sk_rect(sk, P(x - 0.9, y, 8), P(x + 0.9, y, 20)); x += 4
        sk_circle(sk, P(TEMP_HOLE["x"], y, TEMP_HOLE["z"]), TEMP_HOLE["d"] / 2)   # rond gat temperatuursensor
        extrude(c, profiles(sk), 2 * T + 2, CUT, symmetric=True)
    step("Bovenbak: USB, ventilatie en gat temperatuursensor voor", front)

    def sides():
        x = -T / 2
        sk = c.sketches.add(pyz(c, x))
        y = 12.0
        while y < 44:
            sk_rect(sk, P(x, y - 0.9, 10), P(x, y + 0.9, 26)); y += 4
        extrude(c, profiles(sk), 2 * T + 2, CUT, symmetric=True)
        yb = ID + T / 2
        sk2 = c.sketches.add(pxz(c, yb))
        xx = IW - 49.0
        while xx < IW - 7:
            sk_rect(sk2, P(xx - 0.9, yb, 8), P(xx + 0.9, yb, 26)); xx += 4
        extrude(c, profiles(sk2), 2 * T + 2, CUT, symmetric=True)
    step("Bovenbak: ventilatie zijkant/achter", sides)

# ------------------------------------------------------------------ Deksel
def build_lid(c):
    def shape():
        s0 = c.sketches.add(pxy(c, 0)); outline(s0, 0, R_OUT, 0)
        extrude(c, profiles(s0), LID_T, NEW)
        s1 = c.sketches.add(pxy(c, 0))
        sk_rrect(s1, LIP_CLR, LIP_CLR, IW - LIP_CLR, ID - LIP_CLR, R_OUT - T, 0)
        sk_rrect(s1, LIP_CLR + LIP_T, LIP_CLR + LIP_T, IW - LIP_CLR - LIP_T, ID - LIP_CLR - LIP_T, R_OUT - T - LIP_T, 0)
        extrude(c, profiles(s1, "smallest"), LIP_H, JOIN, negative=True)
    step("Deksel: plaat en rand", shape)

    def pocket():
        b = BH
        tot = b["straight"] + b["r"] - b["r_in"]
        s = c.sketches.add(pxy(c, 0))
        sk_circle(s, P(b["cx"], b["cy"], 0), b["r"] + b["wall"])
        extrude(c, profiles(s), tot - LID_T, JOIN, negative=True)
        k = 0                                             # schuin randje in trapjes van 0.5 mm
        while b["r"] - 0.5 * k >= b["r_in"]:
            s2 = c.sketches.add(pxy(c, LID_T))
            sk_circle(s2, P(b["cx"], b["cy"], LID_T), b["r"] - 0.5 * k)
            extrude(c, profiles(s2), min(b["straight"] + 0.5 * k, tot) if b["r"] - 0.5 * k > b["r_in"] else tot + 1, CUT, negative=True)
            k += 1
    step("Deksel: vak BH1750", pocket)

    def magnets():
        s = c.sketches.add(pxy(c, 0))
        for hx, hy in MAGNETS:
            sk_circle(s, P(hx, hy, 0), MAG_POST_R)
        extrude(c, profiles(s), MAG_PAD - 0.2, JOIN, negative=True)
        s2 = c.sketches.add(pxy(c, LID_T))                           # doorgaand gat M3
        for hx, hy in MAGNETS:
            sk_circle(s2, P(hx, hy, LID_T), 1.7)
        extrude(c, profiles(s2), LID_T + MAG_PAD, CUT, negative=True)
        s3 = c.sketches.add(pxy(c, LID_T))                           # verzonken kop
        for hx, hy in MAGNETS:
            sk_circle(s3, P(hx, hy, LID_T), LID_CB_R)
        extrude(c, profiles(s3), LID_CB_D, CUT, negative=True)
    step("Deksel: nokjes met schroefgaten", magnets)

    def vents():
        s = c.sketches.add(pxy(c, LID_T))
        for (xa, xb, ya, yb) in [(PCB_DX + 10, PCB_DX + 34, 12, 40), (PCB_DX + 55, PCB_DX + 79, 18, 44), (160, 204, 20, 50)]:
            x = xa
            while x < xb:
                sk_rect(s, P(x - 0.9, ya, LID_T), P(x + 0.9, yb, LID_T)); x += 4
        extrude(c, profiles(s), LID_T + 1, CUT, negative=True)
    step("Deksel: ventilatie", vents)

# ------------------------------------------------------------------ main
def run(context):
    global design
    try:
        doc = app.documents.add(adsk.core.DocumentTypes.FusionDesignDocumentType)
        design = adsk.fusion.Design.cast(app.activeProduct)
        design.designType = adsk.fusion.DesignTypes.ParametricDesignType
        build_sokkel(new_comp("Sokkel (hoekzuilen + stripdrager)", -(BAND_H + SOK_PLATE)))
        build_feet(new_comp("Voetjes (4x)", -(BAND_H + SOK_PLATE) - FOOT_H + 1.0))
        build_panelen(new_comp("Lichtband panelen (lasercut 3 mm acryl)", -(BAND_H + GROOVE)))
        build_base(new_comp("Voet (voeding 230V)", 0))
        build_tray(new_comp("Bovenbak (elektronica)", BASE_TOP))
        build_lid(new_comp("Deksel", BASE_TOP + TRAY_TOP))
        app.activeViewport.fit()
        ui.messageBox("Kamersensor behuizing klaar.\n\n" + "\n".join(LOG))
    except Exception:
        ui.messageBox("Fout:\n" + traceback.format_exc())

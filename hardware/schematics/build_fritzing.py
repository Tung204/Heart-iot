"""Sinh heart-iot-breadboard.fzz (Fritzing) từ bảng nối dây trong file này.

Nguồn gán chân: BOM bản 2 ngày 23/12/2026, mục 02 "Sơ đồ khối và gán chân đề xuất".
Chạy:  python hardware/schematics/build_fritzing.py
Chỉ dùng thư viện chuẩn. Tọa độ theo hệ 90 px/inch của Fritzing (1 lỗ = 9 px).
"""
from __future__ import annotations

import sys
import zipfile
from pathlib import Path
from xml.sax.saxutils import escape, quoteattr

OUT = Path(__file__).with_name("heart-iot-breadboard.fzz")
VERSION = "0.9.4"

# --------------------------------------------------------------- màu dây theo net
RED, BLACK, BLUE, GREEN = "#cc1414", "#404040", "#418dd9", "#25cc35"
YELLOW, ORANGE, PURPLE, WHITE = "#ffe24d", "#ef6100", "#ab58a2", "#8c8c8c"
BROWN = "#8c3b00"


# ============================================================== linh kiện tự vẽ
def txt(x, y, s, size=4.2, fill="#ffffff", anchor="middle", weight="normal"):
    return (f'<text x="{x}" y="{y}" font-family="\'Droid Sans\'" font-size="{size}" '
            f'text-anchor="{anchor}" font-weight="{weight}" fill="{fill}">{escape(s)}</text>')


def pad(i, x, y, r=2.6, hole=True):
    s = f'<circle id="connector{i}pin" cx="{x}" cy="{y}" r="{r}" fill="#d9b44a" stroke="#8a6a1c" stroke-width="0.5"/>'
    return s + (f'<circle cx="{x}" cy="{y}" r="1.1" fill="#3a3a3a"/>' if hole else "")


def header(pins, x0, y, label_dy, fill="#ffffff"):
    out = []
    for i, name in enumerate(pins):
        x = x0 + 9 * i
        out.append(pad(i, x, y))
        out.append(txt(x, y + label_dy, name, 3.7, fill))
    return "".join(out)


class Part:
    def __init__(self, key, title, w, h, art, pins, buses=(), props=None, desc=""):
        self.key, self.title, self.w, self.h = key, title, w, h
        self.art, self.pins, self.buses = art, pins, buses  # pins: [(name, x, y)]
        self.props = props or {}
        self.desc = desc
        self.module_id = f"heart-iot-{key}-v1"

    def svg_breadboard(self):
        return self._svg(self.w, self.h, f'<g id="breadboard">{self.art}</g>')

    def svg_icon(self):
        return self._svg(self.w, self.h, f'<g id="icon">{self.art}</g>')

    @staticmethod
    def _svg(w, h, body):
        return (f'<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" version="1.2" '
                f'width="{w / 90:.5f}in" height="{h / 90:.5f}in" viewBox="0 0 {w} {h}">{body}</svg>')

    def _sides(self):
        half = (len(self.pins) + 1) // 2
        return half

    def svg_schematic(self):
        half = self._sides()
        w, h = 126, 9 * (half + 1)
        b = [f'<rect x="27" y="0.5" width="72" height="{h - 1}" fill="none" stroke="#000000" stroke-width="0.7"/>',
             txt(63, h / 2 + 1.5, self.title.split(" (")[0][:20], 4, "#000000")]
        for i, (name, *_rest) in enumerate(self.pins):
            left = i < half
            y = 9 * ((i if left else i - half) + 1)
            x1, x2 = (0, 27) if left else (126, 99)
            tx = 0 if left else 126
            b.append(f'<line id="connector{i}pin" x1="{x1}" y1="{y}" x2="{x2}" y2="{y}" stroke="#555555" stroke-width="0.7"/>'
                     f'<rect id="connector{i}terminal" x="{tx - 0.05}" y="{y - 0.05}" width="0.1" height="0.1" fill="none"/>'
                     + txt(29 if left else 97, y + 1.3, name, 3.4, "#000000", "start" if left else "end"))
        return self._svg(w, h, f'<g id="schematic">{"".join(b)}</g>')

    def svg_pcb(self):
        n = len(self.pins)
        w, h = 9 * (n + 1), 18
        c = "".join(f'<circle id="connector{i}pin" cx="{9 * (i + 1)}" cy="9" r="2.6" fill="none" stroke="#F7BD13" stroke-width="1.8"/>'
                    for i in range(n))
        return self._svg(w, h, f'<g id="silkscreen"><rect x="1" y="1" width="{w - 2}" height="16" fill="none" stroke="#ffffff" '
                               f'stroke-width="0.7"/></g><g id="copper1"><g id="copper0">{c}</g></g>')

    def fzp(self):
        k = self.key
        def view(name, layers):
            return (f'<{name}><layers image="{layers[0]}/{k}.svg">' +
                    "".join(f'<layer layerId="{x}"/>' for x in layers[1]) + f'</layers></{name}>')
        conns = "".join(
            f'<connector id="connector{i}" name={quoteattr(p[0])} type="male"><description>{escape(p[0])}</description><views>'
            f'<breadboardView><p layer="breadboard" svgId="connector{i}pin"/></breadboardView>'
            f'<schematicView><p layer="schematic" svgId="connector{i}pin" terminalId="connector{i}terminal"/></schematicView>'
            f'<pcbView><p layer="copper0" svgId="connector{i}pin"/><p layer="copper1" svgId="connector{i}pin"/></pcbView>'
            f'</views></connector>' for i, p in enumerate(self.pins))
        buses = "".join(f'<bus id="bus{j}">' + "".join(f'<nodeMember connectorId="connector{i}"/>' for i in b) + "</bus>"
                        for j, b in enumerate(self.buses))
        props = "".join(f'<property name="{escape(a)}">{escape(v)}</property>' for a, v in
                        {"family": f"Heart-IoT {self.key}", "part number": self.key, **self.props}.items())
        return (f'<?xml version="1.0" encoding="UTF-8"?>\n<module fritzingVersion="{VERSION}" moduleId="{self.module_id}">'
                f'<version>1</version><author>Heart-IoT</author><title>{escape(self.title)}</title><label>{escape(self.key)}</label>'
                f'<date>2026-12-27</date><tags><tag>heart-iot</tag></tags><properties>{props}</properties>'
                f'<description>{escape(self.desc)}</description><views>'
                + view("iconView", ("icon", ["icon"])) + view("breadboardView", ("breadboard", ["breadboard"]))
                + view("schematicView", ("schematic", ["schematic"]))
                + view("pcbView", ("pcb", ["copper0", "copper1", "silkscreen"]))
                + f'</views><connectors>{conns}</connectors><buses>{buses}</buses></module>')


def make_parts():
    parts = {}

    # XIAO ESP32C3: 21 x 17,8 mm, USB-C quay sang phải; D0..D6 ở hàng trên (phải -> trái).
    top = ["D6", "D5", "D4", "D3", "D2", "D1", "D0"]
    bot = ["D7", "D8", "D9", "D10", "3V3", "GND", "5V"]
    x0, yt, yb = 10.2, 4.55, 58.55
    a = ['<rect x="0" y="0" width="74.4" height="63.1" rx="6" fill="#1b1b1d"/>',
         '<rect x="17" y="14.5" width="33" height="34" rx="1.5" fill="#c9ccd1" stroke="#8d9198" stroke-width="0.6"/>',
         '<rect x="59" y="16" width="21" height="31" rx="4" fill="#d6d8dc" stroke="#8d9198" stroke-width="0.7"/>',
         txt(33.5, 29, "XIAO", 6.4, "#2a2a2c", weight="bold"), txt(33.5, 36.5, "ESP32C3", 5, "#2a2a2c"),
         txt(69.5, 33, "USB-C", 4.6, "#444444")]
    pins = []
    for i, n in enumerate(top):
        a += [pad(i, x0 + 9 * i, yt), txt(x0 + 9 * i, yt + 7.4, n, 3.7)]
        pins.append((n, x0 + 9 * i, yt))
    for i, n in enumerate(bot):
        a += [pad(7 + i, x0 + 9 * i, yb), txt(x0 + 9 * i, yb - 4.6, n, 3.7)]
        pins.append((n, x0 + 9 * i, yb))
    for j, (n, y) in enumerate((("BAT-", 25.5), ("BAT+", 37.5))):
        a += [pad(14 + j, 5, y, 3, hole=False), txt(9, y + 1.3, n, 3.1, "#ffd24d", "start")]
        pins.append((n, 5, y))
    parts["xiao"] = Part("xiao", "Seeed XIAO ESP32C3", 80, 63.1, "".join(a), pins,
                         buses=((12, 14),),  # BAT- là GND trên board
                         desc="M-01. BAT+/BAT- la hai pad han o MAT DUOI cua board.")

    def module(key, title, names, w, h, margin, colour, art, **kw):
        y = h - 5.5
        body = (f'<rect x="0" y="0" width="{w}" height="{h}" rx="3" fill="{colour}"/>'
                f'<circle cx="6" cy="6" r="3" fill="#ffffff" stroke="#d9b44a" stroke-width="1.2"/>'
                f'<circle cx="{w - 6}" cy="6" r="3" fill="#ffffff" stroke="#d9b44a" stroke-width="1.2"/>'
                + art + header(names, margin, y, -5))
        return Part(key, title, w, h, body, [(n, margin + 9 * i, y) for i, n in enumerate(names)], **kw)

    parts["max30102"] = module(
        "max30102", "MAX30102 PPG module", ["VIN", "GND", "SCL", "SDA", "INT"], 64, 58, 14, "#5b2a86",
        '<rect x="20" y="10" width="24" height="14" rx="1.5" fill="#15151a" stroke="#c9ccd1" stroke-width="0.6"/>'
        '<rect x="23" y="13" width="7" height="8" rx="1" fill="#d42a2a"/><rect x="33" y="13" width="8" height="8" rx="1" fill="#39424f"/>'
        + txt(32, 32, "MAX30102", 5, weight="bold"),
        desc="M-02. I2C 0x57. Thu tu chan khac nhau tuy shop: noi theo chu in tren board.")
    parts["bmi160"] = module(
        "bmi160", "GY-BMI160 IMU module", ["VIN", "GND", "SCL", "SDA", "CS", "SAO"], 61, 58, 8, "#20489c",
        '<rect x="23" y="11" width="15" height="12" rx="1" fill="#15151a"/><circle cx="26" cy="14" r="0.9" fill="#ffffff"/>'
        + txt(30.5, 32, "GY-BMI160", 5, weight="bold"),
        desc="M-03. SAO (SDO) noi GND = dia chi 0x68; CS noi 3V3 = che do I2C.")

    # Nút SOS 12 x 12 mm, nắp đỏ.
    a = ('<rect x="10.5" y="42" width="3.6" height="11" fill="#a9adb3"/><rect x="28.5" y="42" width="3.6" height="11" fill="#a9adb3"/>'
         '<rect x="0" y="0" width="42.5" height="42.5" rx="3" fill="#2a2a2d"/>'
         '<circle cx="21.25" cy="21.25" r="16.5" fill="#c91d1d" stroke="#7f1010" stroke-width="1"/>'
         '<circle cx="21.25" cy="21.25" r="12.5" fill="#e23232"/>' + txt(21.25, 24.4, "SOS", 9, weight="bold")
         + pad(0, 12.3, 53, 2.2, False) + pad(1, 30.3, 53, 2.2, False))
    parts["sos"] = Part("sos", "Nut SOS 12x12 mm", 42.5, 56, a, [("A", 12.3, 53), ("B", 30.3, 53)], desc="M-05")

    # Pin LiPo có PCM.
    a = ('<rect x="0" y="0" width="112" height="84" rx="5" fill="#c3c8cf" stroke="#8d9198" stroke-width="0.8"/>'
         '<rect x="88" y="0" width="24" height="84" rx="3" fill="#e0a52c"/><rect x="93" y="14" width="13" height="56" rx="1" fill="#1f6b3a"/>'
         + txt(43, 34, "LiPo 1S 3.7V", 8.4, "#25282d", weight="bold") + txt(43, 46, ">= 400 mAh", 7, "#25282d")
         + txt(43, 57, "co mach bao ve (PCM)", 5.4, "#25282d")
         + pad(0, 106, 26, 3, False) + pad(1, 106, 58, 3, False) + txt(99, 28.4, "-", 8) + txt(99, 60.6, "+", 8))
    parts["lipo"] = Part("lipo", "Pin LiPo 1S co PCM", 112, 84, a, [("BAT-", 106, 26), ("BAT+", 106, 58)], desc="M-04")

    # Công tắc trượt SS12D00.
    a = ("".join(f'<rect x="{5.2 + 9 * i}" y="2" width="1.8" height="12" fill="#a9adb3"/>' for i in range(3))
         + '<rect x="0" y="12" width="30.2" height="14" rx="1" fill="#b9bdc4" stroke="#7d8188" stroke-width="0.7"/>'
         '<rect x="8" y="24" width="8" height="8" rx="1" fill="#1b1b1d"/>' + txt(8, 20.5, "ON", 4.4, "#25282d") + txt(22, 20.5, "OFF", 4.4, "#25282d")
         + "".join(pad(i, 6.1 + 9 * i, 3, 2, False) for i in range(3)))
    parts["switch"] = Part("switch", "Cong tac SS12D00", 30.2, 32, a,
                           [("1", 6.1, 3), ("2 COM", 15.1, 3), ("3", 24.1, 3)], desc="M-09")

    # Cặp pogo nam châm: nửa trên trên vòng, nửa dưới trên đế.
    def half(y, colour, label):
        return (f'<rect x="0" y="{y}" width="58" height="22" rx="8" fill="{colour}"/>'
                f'<circle cx="7.5" cy="{y + 11}" r="4" fill="#d6d8dc"/><circle cx="50.5" cy="{y + 11}" r="4" fill="#d6d8dc"/>'
                + txt(29, y + 13, label, 4.4))
    a = (half(0, "#2f3a4a", "") + half(34, "#4b5563", "")
         + '<line x1="20" y1="22" x2="20" y2="34" stroke="#d9b44a" stroke-width="3" stroke-dasharray="2 1.4"/>'
         '<line x1="38" y1="22" x2="38" y2="34" stroke="#d9b44a" stroke-width="3" stroke-dasharray="2 1.4"/>'
         + pad(0, 20, 5, 2.4, False) + pad(1, 38, 5, 2.4, False) + pad(2, 20, 51, 2.4, False) + pad(3, 38, 51, 2.4, False)
         + txt(20, 14, "5V", 4.6) + txt(38, 14, "GND", 4.6) + txt(20, 45, "5V", 4.6) + txt(38, 45, "GND", 4.6))
    parts["pogo"] = Part("pogo", "Pogo nam cham 2 chan", 58, 56, a,
                         [("VONG 5V", 20, 5), ("VONG GND", 38, 5), ("DE 5V", 20, 51), ("DE GND", 38, 51)],
                         buses=((0, 2), (1, 3)), desc="M-10. Ve o trang thai vong dang dat len de.")

    a = ('<rect x="0" y="0" width="58" height="44" rx="3" fill="#20489c"/>'
         '<rect x="13" y="28" width="32" height="20" rx="4" fill="#d6d8dc" stroke="#8d9198" stroke-width="0.7"/>'
         + txt(29, 40, "USB-C", 6, "#444444") + pad(0, 20, 5.5) + pad(1, 38, 5.5) + txt(20, 14, "5V", 4.6) + txt(38, 14, "GND", 4.6)
         + txt(29, 23.5, "CC1 CC2: 5.1k", 4.6))
    parts["usbc"] = Part("usbc", "Module USB-C cai (CC 5.1k)", 58, 48, a, [("5V", 20, 5.5), ("GND", 38, 5.5)], desc="M-10")

    a = ('<path d="M11 3 L11 22 M29 3 L29 22" stroke="#a9adb3" stroke-width="1.6" fill="none"/>'
         '<circle cx="20" cy="32" r="17.7" fill="#c9ccd1" stroke="#7d8188" stroke-width="0.8"/><circle cx="20" cy="32" r="13" fill="#dfe1e5"/>'
         + txt(20, 32, "MOTOR", 5.2, "#25282d", weight="bold") + txt(20, 38, "1027 3V", 4.4, "#25282d")
         + pad(0, 11, 3, 2.2, False) + pad(1, 29, 3, 2.2, False))
    parts["motor"] = Part("motor", "Motor rung ERM 1027", 40, 50.5, a, [("-", 11, 3), ("+", 29, 3)], desc="M-06")

    a = ('<path d="M14 3 L14 14 M32 3 L32 14" stroke="#a9adb3" stroke-width="1.6" fill="none"/>'
         '<circle cx="23" cy="31" r="21.3" fill="#1b1b1d"/><circle cx="23" cy="31" r="17" fill="none" stroke="#3a3a3e" stroke-width="0.8"/>'
         '<circle cx="23" cy="31" r="3.4" fill="#000000" stroke="#55555a" stroke-width="0.8"/>'
         + txt(23, 44, "COI THU DONG", 4.2) + txt(32, 22, "+", 7) + pad(0, 14, 3, 2.2, False) + pad(1, 32, 3, 2.2, False))
    parts["buzzer"] = Part("buzzer", "Coi thu dong 3V", 46, 53, a, [("-", 14, 3), ("+", 32, 3)], desc="M-07")
    return parts


# ============================================================== linh kiện lõi Fritzing
# (moduleId, path, w, h, {connector: (gốc chân trong hệ của linh kiện)})
CORE = {
    "resistor": ("ResistorModuleID", "resistor.fzp", 38.6253, 8.739, {0: (2.619, 4.541), 1: (36.006, 4.541)}),
    "led": ("3mmColorLEDModuleID", "LED-generic-3mm.fzp", 19.32, 36.509, {0: (5.659, 36.509), 1: (14.661, 36.509)}),
    "ccap": ("100milCeramicCapacitorModuleID", "capacitor_ceramic_100mil.fzp", 16.9524, 22.3443,
             {0: (3.969, 22.344), 1: (12.99, 22.344)}),
    "ecap": ("SmallElectrolyticCapacitorModuleID", "capacitor_electrolytic_small.fzp", 17.7174, 43.4394,
             {0: (4.401, 43.439), 1: (13.401, 43.439)}),
    "schottky": ("145554CBFC44diode", "diode_schottky_1N5817_300mil.fzp", 37.3487, 9, {0: (2.617, 4.537), 1: (34.731, 4.537)}),
    "diode": ("3254CBFC44diode", "diode_1N4001_300mil.fzp", 37.3487, 9, {0: (2.617, 4.537), 1: (34.731, 4.537)}),
    "npn": ("NPN-to92-ebc", "transistor_signal_NPN_TO92_EBC.fzp", 20.6586, 30.1012,
            {0: (1.35, 30.101), 1: (10.326, 30.101), 2: (19.309, 30.101)}),
    "button": ("20A9BBEE34_ST", "pushbutton_4_horizontal.fzp", 22.0662, 29.7018, None),
}
BUTTON_PINS = {0: (19.895, 1.914), 1: (19.895, 27.789), 2: (1.895, 1.914), 3: (1.895, 27.789)}
ROW_Y = {"A": 144, "B": 135, "C": 126, "D": 117, "E": 108, "F": 81, "G": 72, "H": 63, "I": 54, "J": 45,
         "W": 180, "X": 171, "Y": 18, "Z": 9}  # rãnh nguồn: W, Y = 3V3; X, Z = GND


def hole(name):
    """'16A' -> tọa độ lỗ trên breadboard 830."""
    return 4.65 + 9 * int(name[:-1]), ROW_Y[name[-1]]


class Sketch:
    def __init__(self):
        self.items, self.wires, self.links = [], [], {}
        self.next_index = 1000
        self.parts = make_parts()
        self.board = self._add("BB", "Breadboard-RSR03MB102-ModuleID", "breadboard2.fzp", "Breadboard 830", 0, 0,
                               layer="breadboardbreadboard", z=1.5)

    def _add(self, ref, module, path, title, x, y, layer="breadboard", z=2.5, m=None, props=None, legs=None, dims=(0, 0)):
        item = dict(ref=ref, module=module, path=path, title=title, x=x, y=y, layer=layer, z=z + len(self.items) * 1e-4, m=m,
                    props=props or {}, legs=legs or {}, index=self.next_index, dims=dims)
        self.next_index += 2
        self.items.append(item)
        return item

    def link(self, a, b):
        self.links.setdefault(a, []).append(b)
        self.links.setdefault(b, []).append(a)

    # ---- đặt linh kiện
    def custom(self, ref, key, title, x, y):
        p = self.parts[key]
        it = self._add(ref, p.module_id, f"{key}.fzp", title, x, y)
        it["pins"] = {n: (i, x + px, y + py) for i, (n, px, py) in enumerate(p.pins)}
        return it

    def core(self, ref, kind, title, holes, cx=None, y=None, flip=False, props=None):
        """Đặt linh kiện có chân uốn; holes = {connector: 'lỗ'}."""
        module, path, w, h, starts = CORE[kind]
        pts = {c: hole(n) for c, n in holes.items()}
        cx = sum(p[0] for p in pts.values()) / len(pts) if cx is None else cx
        x = cx - w / 2
        if y is None:
            y = next(iter(pts.values()))[1] - starts[0][1] if not flip else next(iter(pts.values()))[1] - (h - starts[0][1])
        legs = {}
        for c, (hx, hy) in pts.items():
            sx, sy = starts[c]
            if flip:
                legs[c] = (sx, sy, -(hx - (x + w - sx)), -(hy - (y + h - sy)))
            else:
                legs[c] = (sx, sy, hx - (x + sx), hy - (y + sy))
        it = self._add(ref, module, path, title, x, y, m=(-1, -1, w, h) if flip else None, props=props, legs=legs)
        for c, n in holes.items():
            self.link((it["index"], f"connector{c}", "breadboard"), self.bb(n))
        return it

    def bb(self, name):
        return self.board["index"], f"pin{name}", "breadboardbreadboard"

    def _end(self, e):
        if isinstance(e, str):
            return self.bb(e), hole(e)
        item, pin = e
        i, x, y = item["pins"][pin]
        return (item["index"], f"connector{i}", "breadboard"), (x, y)

    def wire(self, net, colour, start, *path):
        """Dây gấp khúc; điểm giữa là (x, y), None = giữ tọa độ của điểm trước/đầu cuối."""
        *mid, end = path
        a, pa = self._end(start)
        b, pb = self._end(end)
        pts = [pa]
        for x, y in mid:
            pts.append((pts[-1][0] if x is None else x, pts[-1][1] if y is None else y))
        pts.append(pb)
        prev = a
        for (x1, y1), (x2, y2) in zip(pts, pts[1:]):
            idx = self.next_index
            self.next_index += 2
            self.wires.append(dict(index=idx, x=x1, y=y1, dx=x2 - x1, dy=y2 - y1, colour=colour, net=net))
            self.link(prev, (idx, "connector0", "breadboardWire"))
            prev = (idx, "connector1", "breadboardWire")
        self.link(prev, b)

    # ---- xuất
    def _connects(self, key):
        return "".join(f'<connect connectorId="{c}" modelIndex="{i}" layer="{l}"/>' for i, c, l in self.links.get(key, []))

    def xml(self):
        o = [f'<?xml version="1.0" encoding="UTF-8"?>\n<module fritzingVersion="{VERSION}">',
             '<views><view name="breadboardView" backgroundColor="#ffffff" gridSize="0.1in" showGrid="0" alignToGrid="0" viewFromBelow="0"/>'
             '<view name="schematicView" backgroundColor="#ffffff" gridSize="0.1in" showGrid="1" alignToGrid="1" viewFromBelow="0"/>'
             '<view name="pcbView" backgroundColor="#333333" gridSize="0.1in" showGrid="1" alignToGrid="1" viewFromBelow="0"/></views><instances>']
        for n, it in enumerate(self.items):
            idx, layer = it["index"], it["layer"]
            conns = sorted({k[1] for k in self.links if k[0] == idx})
            body = ""
            for c in conns:
                num = int(c[9:]) if c.startswith("connector") else None
                if num in it["legs"]:
                    sx, sy, lx, ly = it["legs"][num]
                    geo = (f'<geometry x="{sx}" y="{sy}"/><leg><point x="0" y="0"/><bezier/>'
                           f'<point x="{lx:.4f}" y="{ly:.4f}"/><bezier/></leg>')
                else:
                    geo = '<geometry x="0" y="0"/>'
                body += f'<connector connectorId="{c}" layer="{layer}">{geo}<connects>{self._connects((idx, c, layer))}</connects></connector>'
            tr = ""
            if it["m"]:
                a, d, tx, ty = it["m"]
                tr = f'<transform m11="{a}" m12="0" m13="0" m21="0" m22="{d}" m23="0" m31="{tx}" m32="{ty}" m33="1"/>'
            props = "".join(f"<property name={quoteattr(k)} value={quoteattr(v)}/>" for k, v in it["props"].items())
            sx, sy = 180 * (n % 5), 140 * (n // 5)
            o.append(f'<instance moduleIdRef="{it["module"]}" modelIndex="{idx}" path="{it["path"]}">{props}<title>{escape(it["title"])}</title><views>'
                     f'<breadboardView layer="{layer}"><geometry z="{it["z"]:.4f}" x="{it["x"]:.4f}" y="{it["y"]:.4f}">{tr}</geometry>'
                     f'<connectors>{body}</connectors></breadboardView>')
            if it["ref"] == "BB":
                o.append('</views></instance>')
                continue
            o.append(f'<schematicView layer="schematic"><geometry z="2.5" x="{sx}" y="{sy}"/></schematicView>'
                     f'<pcbView layer="copper0"><geometry z="5.5" x="{sx}" y="{sy}"/></pcbView></views></instance>')
        for n, w in enumerate(self.wires):
            ends = "".join(f'<connector connectorId="{c}" layer="breadboardWire"><geometry x="0" y="0"/><connects>'
                           f'{self._connects((w["index"], c, "breadboardWire"))}</connects></connector>' for c in ("connector0", "connector1"))
            o.append(f'<instance moduleIdRef="WireModuleID" modelIndex="{w["index"]}" path=":/resources/parts/core/wire.fzp"><title>{escape(w["net"])} {n + 1}</title>'
                     f'<views><breadboardView layer="breadboardWire"><geometry z="{3.5 + n * 1e-4:.4f}" x="{w["x"]:.4f}" y="{w["y"]:.4f}" x1="0" y1="0" '
                     f'x2="{w["dx"]:.4f}" y2="{w["dy"]:.4f}" wireFlags="64"/><wireExtras mils="22.2222" color="{w["colour"]}" opacity="1" banded="0"/>'
                     f'<connectors>{ends}</connectors></breadboardView></views></instance>')
        o.append("</instances></module>")
        return "".join(o)

    def save(self, path):
        used = {it["module"] for it in self.items}
        with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr(path.with_suffix(".fz").name, self.xml())
            for p in self.parts.values():
                if p.module_id not in used:
                    continue
                z.writestr(f"part.{p.key}.fzp", p.fzp())
                for view in ("icon", "breadboard", "schematic", "pcb"):
                    z.writestr(f"svg.{view}.{p.key}.svg", getattr(p, f"svg_{view}")())

    # ---- kiểm net: gộp mọi điểm nối (lỗ breadboard, dây, bus trong linh kiện)
    def nets(self):
        parent = {}

        def find(a):
            parent.setdefault(a, a)
            while parent[a] != a:
                parent[a] = parent[parent[a]]
                a = parent[a]
            return a

        def join(a, b):
            parent[find(a)] = find(b)

        def node(k):
            i, c, _ = k
            if i == self.board["index"]:
                col, row = c[3:-1], c[-1]
                return ("rail", row) if row in "WXYZ" else ("bb", col, "A-E" if row in "ABCDE" else "F-J")
            return i, c
        for a, bs in self.links.items():
            for b in bs:
                join(node(a), node(b))
        for w in self.wires:
            join((w["index"], "connector0"), (w["index"], "connector1"))
        by_mod = {p.module_id: p for p in self.parts.values()}
        names = {}
        for it in self.items:
            p = by_mod.get(it["module"])
            for b in (p.buses if p else ()):
                for c in b[1:]:
                    join((it["index"], f"connector{b[0]}"), (it["index"], f"connector{c}"))
            if p:
                for n, (i, *_xy) in it["pins"].items():
                    names[(it["index"], f"connector{i}")] = f"{it['ref']}.{n}"
            elif it["ref"] != "BB":
                for k in self.links:
                    if k[0] == it["index"]:
                        names[(k[0], k[1])] = f"{it['ref']}.{k[1][9:]}"
        groups = {}
        for k, n in names.items():
            groups.setdefault(find(k), set()).add(n)
        return {frozenset(g) for g in groups.values() if len(g) > 1}


def build():
    s = Sketch()
    res = lambda v: {"resistance": v, "pin spacing": "400 mil", "bands": "4", "tolerance": "±5%"}

    xiao = s.custom("U1", "xiao", "U1 XIAO ESP32C3", 148.65 - 10.2, 72 - 4.55)
    for i, n in enumerate(["D6", "D5", "D4", "D3", "D2", "D1", "D0"]):
        s.link((xiao["index"], f"connector{i}", "breadboard"), s.bb(f"{16 + i}G"))
    for i in range(7):
        s.link((xiao["index"], f"connector{7 + i}", "breadboard"), s.bb(f"{16 + i}C"))
    bmi = s.custom("U3", "bmi160", "U3 GY-BMI160", 40.65 - 8, -122)
    ppg = s.custom("U2", "max30102", "U2 MAX30102", 112.65 - 14, -122)

    # Nút Hủy 6x6 (lõi Fritzing) và SOS 12x12.
    m, path, *_ = CORE["button"]
    cancel = s._add("S2", m, path, "S2 HUY / XAC NHAN", 202.65 - 1.895, -69.5 - 27.789)
    cancel["pins"] = {f"{c}": (c, cancel["x"] + px, cancel["y"] + py) for c, (px, py) in BUTTON_PINS.items()}
    sos = s.custom("S1", "sos", "S1 SOS", 256.65 - 12.3, -69.5 - 53)

    # ---- hàng trên: LED, I2C, nút, chia áp pin
    s.wire("3V3", RED, (bmi, "VIN"), "4Y"); s.wire("GND", BLACK, (bmi, "GND"), "5Z")
    s.wire("SCL", YELLOW, (bmi, "SCL"), (None, -21), (157.65, None), "17J")
    s.wire("SDA", BLUE, (bmi, "SDA"), (None, -31), (166.65, None), "18J")
    s.wire("3V3", RED, (bmi, "CS"), (None, -7), (85.65, None), "9Y")
    s.wire("GND", BLACK, (bmi, "SAO"), (None, -15), (94.65, None), "10Z")
    s.wire("3V3", RED, (ppg, "VIN"), "12Y"); s.wire("GND", BLACK, (ppg, "GND"), "13Z")
    s.wire("SCL", YELLOW, (ppg, "SCL"), (None, -11), (157.65, None), "17I")
    s.wire("SDA", BLUE, (ppg, "SDA"), (None, -41), (166.65, None), "18I")

    s.core("D1", "led", "D1 LED", {0: "2F", 1: "8F"}, cx=49.65, y=22, props={"color": "Green (570nm)"})
    s.core("R5", "resistor", "R5 330", {0: "8G", 1: "12G"}, props=res("330"))
    s.wire("LED", ORANGE, "16J", (None, 32), (112.65, None), "12J")
    s.wire("GND", BLACK, "2J", (None, 9), "3Z")

    s.wire("CANCEL", WHITE, "19J", (None, -30), (202.65, None), (cancel, "3"))
    s.wire("GND", BLACK, (cancel, "1"), "24Z")
    s.wire("SOS", PURPLE, "20J", (None, -14), (256.65, None), (sos, "A"))
    s.wire("GND", BLACK, (sos, "B"), "30Z")

    s.core("R6", "resistor", "R6 200k", {0: "28F", 1: "32F"}, props=res("200k"))
    s.core("R7", "resistor", "R7 200k", {0: "32G", 1: "36G"}, props=res("200k"))
    s.core("C1", "ccap", "C1 100nF", {0: "32H", 1: "36H"}, y=33, props={"capacitance": "100nF"})
    s.wire("VBAT_ADC", GREEN, "21J", (None, 31), (292.65, None), "32J")
    s.wire("GND", BLACK, "36J", "36Z")

    # ---- nguồn
    s.wire("3V3", RED, "20A", "21W"); s.wire("GND", BLACK, "21A", "22X")
    s.wire("3V3", RED, "61Y", (578, None), (None, 180), "61W")
    s.wire("GND", BLACK, "60Z", (590, None), (None, 171), "60X")
    lipo = s.custom("BT1", "lipo", "BT1 LiPo", 4, 229)
    sw = s.custom("SW1", "switch", "SW1", 160 - 6.1, 225)
    s.wire("GND", BLACK, (xiao, "BAT-"), (124, None), (None, 255), (lipo, "BAT-"))
    s.wire("VBAT", RED, (lipo, "BAT+"), (146, None), (None, 217), (160.0, None), (sw, "1"))
    s.wire("VBAT_SW", BROWN, (sw, "2 COM"), (None, 203), (134, None), (None, 104.95), (xiao, "BAT+"))
    s.wire("VBAT_SW", BROWN, (sw, "2 COM"), (None, 210), (250, None), (None, 72), "28G")

    s.core("D4", "schottky", "D4 1N5819", {0: "22B", 1: "26B"})
    pogo = s.custom("J1", "pogo", "J1 POGO", 238.65 - 20, 226)
    usb = s.custom("J2", "usbc", "J2 USB-C 5V", 238.65 - 20, 304)
    s.wire("5V_DOCK", ORANGE, (pogo, "VONG 5V"), "26A"); s.wire("GND", BLACK, (pogo, "VONG GND"), "28X")
    s.wire("5V_DOCK", ORANGE, (usb, "5V"), (pogo, "DE 5V")); s.wire("GND", BLACK, (usb, "GND"), (pogo, "DE GND"))

    # ---- hai khối lái tải giống nhau: motor (D10) và còi (D7)
    def driver(o, q, rb, rpd, d, net):
        h = lambda c, r: f"{c + o}{r}"
        s.core(rb, "resistor", f"{rb} 1k", {0: h(30, "E"), 1: h(34, "E")}, props=res("1k"))
        s.core(rpd, "resistor", f"{rpd} 10k", {0: h(29, "D"), 1: h(34, "D")}, props=res("10k"))
        s.core(q, "npn", f"{q} 2N2222A", {0: h(36, "C"), 1: h(37, "C"), 2: h(38, "C")}, y=126 - 39.07)
        s.core(d, "diode", f"{d} 1N4148", {0: h(42, "B"), 1: h(38, "B")}, flip=True)
        s.wire(net, GREEN, h(34, "B"), h(37, "B"))
        s.wire("GND", BLACK, h(29, "A"), h(29, "X")); s.wire("GND", BLACK, h(36, "A"), h(36, "X"))
        s.wire("3V3", RED, h(42, "A"), h(42, "W"))
    driver(0, "Q1", "R1", "R2", "D2", "MOTOR_B")
    driver(17, "Q2", "R3", "R4", "D3", "BUZZER_B")
    s.wire("MOTOR", BLUE, "19A", (None, 150.5), (274.65, None), "30A")
    s.wire("BUZZER", PURPLE, "16A", (None, 157.5), (427.65, None), "47A")
    motor = s.custom("M1", "motor", "M1 MOTOR", 346.65 - 11, 235)
    buzz = s.custom("BZ1", "buzzer", "BZ1 COI", 499.65 - 14, 235)
    s.wire("MOTOR_N", BLUE, "38A", (motor, "-")); s.wire("3V3", RED, (motor, "+"), "40W")
    s.wire("BUZZER_N", PURPLE, "55A", (buzz, "-")); s.wire("3V3", RED, (buzz, "+"), "57W")
    s.core("C2", "ecap", "C2 100uF", {0: "43B", 1: "44B"}, props={"capacitance": "100µF"})
    s.wire("GND", BLACK, "43A", "43X"); s.wire("3V3", RED, "44A", "45W")
    return s


# Net mong đợi theo bảng gán chân trong BOM v2. Sai một dây là script dừng.
EXPECTED = {
    "3V3": "U1.3V3 U2.VIN U3.VIN U3.CS D2.0 D3.0 M1.+ BZ1.+ C2.1",
    "GND": "U1.GND U1.BAT- BT1.BAT- U2.GND U3.GND U3.SAO D1.0 S1.B S2.1 R7.1 C1.1 R2.0 R4.0 Q1.0 Q2.0 C2.0 "
           "J1.VONG_GND J1.DE_GND J2.GND",
    "SDA (D4)": "U1.D4 U2.SDA U3.SDA", "SCL (D5)": "U1.D5 U2.SCL U3.SCL",
    "LED (D6)": "U1.D6 R5.1", "LED anode": "R5.0 D1.1",
    "SOS (D2)": "U1.D2 S1.A", "Huy (D3)": "U1.D3 S2.3",
    "ADC pin (D1)": "U1.D1 R6.1 R7.0 C1.0",
    "Coi (D7)": "U1.D7 R3.0", "Coi B": "R3.1 R4.1 Q2.1", "Coi C": "Q2.2 D3.1 BZ1.-",
    "Motor (D10)": "U1.D10 R1.0", "Motor B": "R1.1 R2.1 Q1.1", "Motor C": "Q1.2 D2.1 M1.-",
    "Pin +": "BT1.BAT+ SW1.1", "Pin sau cong tac": "SW1.2_COM U1.BAT+ R6.0",
    "5V de sac": "J2.5V J1.DE_5V J1.VONG_5V D4.1", "5V vao XIAO": "D4.0 U1.5V",
}


def check(s):
    want = {frozenset(x.replace("_", " ") for x in v.split()): k for k, v in EXPECTED.items()}
    got = s.nets()
    missing = [want[w] for w in want if w not in got]
    extra = [sorted(g) for g in got if g not in want]
    if missing or extra:
        sys.exit(f"SAI NET\n  thieu: {missing}\n  la: {extra}")
    print(f"Kiem net: {len(got)}/{len(want)} net khop bang gan chan BOM v2")


if __name__ == "__main__":
    sketch = build()
    check(sketch)
    sketch.save(OUT)
    print(f"Da ghi {OUT.name}: {len(sketch.items)} linh kien, {len(sketch.wires)} doan day")

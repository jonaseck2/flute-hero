"""Render a Melody to a labelled grey page with Verovio.

Boxes come from a second, colour-coded render: every target glyph gets a unique colour, everything
else is drawn white and text is removed, anti-aliasing is off, and each box is read from its pixels.
The class comes from the SMuFL code point of the glyph (see the sheet-scan skill).
"""
import io
import random
import re
import xml.etree.ElementTree as ET

import cv2
import numpy as np
import resvg_py
import verovio
from PIL import Image

from classes import SYMBOL_INDEX
from melody import bars

SVG = "http://www.w3.org/2000/svg"
XLINK = "http://www.w3.org/1999/xlink"
ET.register_namespace("", SVG)
ET.register_namespace("xlink", XLINK)

GLYPH = {
    "E0A2": "noteheadWhole", "E0A3": "noteheadHalf", "E0A4": "noteheadBlack",
    "E4E3": "restWhole", "E4E4": "restHalf", "E4E5": "restQuarter", "E4E6": "rest8th", "E4E7": "rest16th",
    "E262": "accidentalSharp", "E260": "accidentalFlat", "E261": "accidentalNatural",
    "E050": "clefG",
    "E082": "timeSig2", "E083": "timeSig3", "E084": "timeSig4", "E086": "timeSig6", "E088": "timeSig8",
}
STEP_PC = {"c": 0, "d": 2, "e": 4, "f": 5, "g": 7, "a": 9, "b": 11}
SHARPS, FLATS = "fcgdaeb", "beadgcf"
DUR = {4.0: "1", 2.0: "2", 1.0: "4", 0.5: "8", 0.25: "16"}
SYLLABLES = ["la", "li", "lo", "sol", "dag", "ro", "sen", "ju", "le", "vin", "den", "går", "ka", "na", "hej", "tra", "pa"]
CHORDS = ["C", "G", "D", "Am", "Em", "F", "D7", "G7", "Bb", "Dm", "A7", "E7"]
PENCIL = "CDEFGAHcdefgah"

try:
    verovio.enableLog(verovio.LOG_OFF)
except Exception:  # older bindings
    pass


def key_alter(step, fifths):
    if fifths > 0 and step in SHARPS[:fifths]:
        return 1
    if fifths < 0 and step in FLATS[:-fifths]:
        return -1
    return 0


def spell(midi, fifths):
    pc = midi % 12
    cands = [(s, a) for s in STEP_PC for a in (-1, 0, 1) if (STEP_PC[s] + a) % 12 == pc]
    pref = 1 if fifths >= 0 else -1
    step, alt = min(cands, key=lambda c: (c[1] != key_alter(c[0], fifths), c[1] != pref, c[1] != 0))
    octave = (midi - alt - STEP_PC[step]) // 12 - 1
    return step, alt, octave


def _beam_groups(bar, beat):
    """Indices of consecutive flagged notes inside one beat, as lists of length >= 2."""
    groups, cur, pos, cur_beat = [], [], 0.0, None
    for i, (midi, ql, dotted) in enumerate(bar):
        base = ql / 1.5 if dotted else ql
        b = int(pos // beat + 1e-9)
        flagged = midi is not None and base <= 0.5
        if flagged and (cur_beat is None or b == cur_beat) and int((pos + ql - 1e-9) // beat) == b:
            cur.append(i)
            cur_beat = b
        else:
            if len(cur) >= 2:
                groups.append(cur)
            cur, cur_beat = ([i], b) if flagged and int((pos + ql - 1e-9) // beat) == b else ([], None)
        pos += ql
    if len(cur) >= 2:
        groups.append(cur)
    return groups


def melody_to_mei(m, systems, rng, lyrics_p=0.5, chords_p=0.3, voices=1):
    fifths = m.key_fifths
    key = "0" if fifths == 0 else f"{abs(fifths)}{'s' if fifths > 0 else 'f'}"
    bs = bars(m)
    per = -(-len(bs) // systems)
    beat = 1.5 if m.time_sig[1] == 8 else 1.0
    lyric_sys = {s for s in range(systems) if rng.random() < lyrics_p}
    chord_sys = {s for s in range(systems) if rng.random() < chords_p}
    staff_defs = "".join(f'<staffDef n="{s}" lines="5" clef.shape="G" clef.line="2"/>' for s in range(1, voices + 1))
    grp = ' symbol="bracket"' if voices > 1 else ""
    out = ['<?xml version="1.0" encoding="UTF-8"?><mei xmlns="http://www.music-encoding.org/ns/mei" meiversion="5.0">'
           '<meiHead><fileDesc><titleStmt><title/></titleStmt><pubStmt/></fileDesc></meiHead><music><body><mdiv><score>'
           f'<scoreDef key.sig="{key}" meter.count="{m.time_sig[0]}" meter.unit="{m.time_sig[1]}">'
           f'<staffGrp{grp}>{staff_defs}</staffGrp></scoreDef><section>']
    k = 0
    for bi, bar in enumerate(bs):
        sysno = bi // per
        if bi and bi % per == 0:
            out.append("<sb/>")
        right = ' right="end"' if bi == len(bs) - 1 else ""
        out.append(f'<measure n="{bi + 1}"{right}><staff n="1"><layer n="1">')
        layer, k2 = _layer(bar, fifths, beat, k, "n", "r", sysno in lyric_sys, rng)
        out.append(layer)
        out.append("</layer></staff>")
        for s in range(2, voices + 1):   # lower voices: same rhythm, a third / sixth below, no lyrics
            low = [(None if mid is None else _below(mid, fifths, 2 * (s - 1)), ql, d) for mid, ql, d in bar]
            out.append(f'<staff n="{s}"><layer n="1">')
            out.append(_layer(low, fifths, beat, k, f"v{s}n", f"v{s}r", False, rng)[0])
            out.append("</layer></staff>")
        k = k2
        if sysno in chord_sys:
            out.append(f'<harm staff="1" tstamp="1">{rng.choice(CHORDS)}</harm>')
        out.append("</measure>")
    out.append("</section></score></mdiv></body></music></mei>")
    return "".join(out)


def _below(midi, fifths, steps):
    """The scale note `steps` diatonic steps below midi (chromatic notes snap down to the scale first)."""
    from melody import scale_pitches
    pool = [p for p in range(40, 100) if p % 12 in scale_pitches(fifths)[1]]
    i = max(j for j, p in enumerate(pool) if p <= midi)
    return pool[max(0, i - steps)]


def _layer(bar, fifths, beat, k, note_prefix, rest_prefix, lyrics, rng):
    out, state = [], {}
    groups = _beam_groups(bar, beat)
    starts = {g[0] for g in groups}
    ends = {g[-1] for g in groups}
    for i, (midi, ql, dotted) in enumerate(bar):
        if i in starts:
            out.append("<beam>")
        base = ql / 1.5 if dotted else ql
        dots = ' dots="1"' if dotted else ""
        if midi is None:
            out.append(f'<rest xml:id="{rest_prefix}{k}" dur="{DUR[base]}"{dots}/>')
        else:
            step, alt, octv = spell(midi, fifths)
            cur = state.get((step, octv), key_alter(step, fifths))
            acc = {1: "s", -1: "f", 0: "n"}[alt]
            if alt != cur:
                accid = f' accid="{acc}"'
                state[(step, octv)] = alt
            else:
                accid = f' accid.ges="{acc}"' if alt else ""
            syl = f'<verse n="1"><syl>{rng.choice(SYLLABLES)}</syl></verse>' if lyrics else ""
            out.append(f'<note xml:id="{note_prefix}{k}" pname="{step}" oct="{octv}" dur="{DUR[base]}"{dots}{accid}>{syl}</note>')
        k += 1
        if i in ends:
            out.append("</beam>")
    return "".join(out), k


def _raster(svg, background=None):
    png = resvg_py.svg_to_bytes(svg_string=svg, background=background) if background else \
        resvg_py.svg_to_bytes(svg_string=svg)
    return np.array(Image.open(io.BytesIO(bytes(png))).convert("RGBA"))


def _set_colour(el, hexcol):
    for a in ("color", "fill", "stroke"):
        el.set(a, hexcol)


def _label_svg(svg):
    """Return (label_svg, targets): targets[i] = (kind, glyph_or_None, element_id_or_parent_note_id)."""
    root = ET.fromstring(svg)
    parent = {c: p for p in root.iter() for c in p}
    root.set("shape-rendering", "crispEdges")
    for el in root.iter(f"{{{SVG}}}svg"):
        _set_colour(el, "#ffffff")
    for t in list(root.iter(f"{{{SVG}}}text")):
        parent[t].remove(t)
    targets = []

    def tag(el, kind, glyph=None, ref=None):
        targets.append((kind, glyph, ref))
        n = len(targets)
        _set_colour(el, f"#{n >> 16 & 255:02x}{n >> 8 & 255:02x}{n & 255:02x}")

    def glyph_of(el):
        u = el if el.tag == f"{{{SVG}}}use" else el.find(f".//{{{SVG}}}use")
        if u is None:
            return None
        m = re.match(r"#(E[0-9A-F]{3})", u.get(f"{{{XLINK}}}href", ""))
        return m.group(1) if m else None

    def note_id(el):
        while el is not None and "note" not in (el.get("class") or "").split():
            el = parent.get(el)
        return el.get("id") if el is not None else None

    gs = [g for g in root.iter(f"{{{SVG}}}g")]
    for g in gs:  # staves first, then reset their child groups to white
        if "staff" in (g.get("class") or "").split():
            tag(g, "staff")
            for c in g:
                if c.tag == f"{{{SVG}}}g":
                    _set_colour(c, "#ffffff")
    for g in gs:
        cls = (g.get("class") or "").split()
        if not cls:
            continue
        c = cls[0]
        if c in ("notehead", "rest", "accid", "keyAccid", "clef"):
            tag(g, c, glyph_of(g), note_id(g) if c == "notehead" else None)
        elif c == "barLine":
            tag(g, "barline")
        elif c == "dots":
            for e in g:
                tag(e, "dot")
        elif c == "meterSig":
            for e in g:
                if e.tag == f"{{{SVG}}}use":
                    tag(e, "meter", glyph_of(e))
    return ET.tostring(root, encoding="unicode"), targets


def _boxes_from_ids(rgba):
    a = rgba[..., 3] == 255
    ids = (rgba[..., 0].astype(np.int64) << 16) | (rgba[..., 1].astype(np.int64) << 8) | rgba[..., 2]
    ys, xs = np.nonzero(a & (ids != 0xFFFFFF) & (ids != 0))
    v = ids[ys, xs]
    u, inv = np.unique(v, return_inverse=True)
    x0 = np.full(len(u), 1e9); y0 = np.full(len(u), 1e9); x1 = np.full(len(u), -1.0); y1 = np.full(len(u), -1.0)
    np.minimum.at(x0, inv, xs); np.minimum.at(y0, inv, ys); np.maximum.at(x1, inv, xs); np.maximum.at(y1, inv, ys)
    return {int(k): (x0[i], y0[i], x1[i] + 1, y1[i] + 1) for i, k in enumerate(u)}


def render_page(m, seed: int, lyrics_p=0.5, chords_p=0.3, pencil_p=0.2, voices=1):
    """-> (grey uint8 page, staff_boxes (N,4), symbol_boxes (M,5) [x0,y0,x1,y1,cls], note_labels)."""
    rng = random.Random(seed * 7919 + 1)
    nb = len(bars(m))
    systems = rng.randint(max(1, -(-nb // 6)), 4)
    spacing = rng.uniform(12, 26)                       # staff line spacing in px
    tk = verovio.toolkit()
    tk.setOptions({"pageWidth": rng.randint(1700, 2300), "pageHeight": 6000, "adjustPageHeight": True,
                   "scale": int(round(spacing / 18 * 100)), "breaks": "encoded", "header": "none",
                   "footer": "none", "pageMarginTop": rng.randint(80, 300), "pageMarginBottom": rng.randint(80, 300),
                   "pageMarginLeft": rng.randint(60, 200), "pageMarginRight": rng.randint(60, 200),
                   "spacingSystem": rng.randint(6, 16)})
    if not tk.loadData(melody_to_mei(m, systems, rng, lyrics_p, chords_p, voices)):
        raise RuntimeError("verovio could not load the generated MEI")
    svg = tk.renderToSVG(1)
    page = _raster(svg, background="white")
    grey = cv2.cvtColor(page[..., :3], cv2.COLOR_RGB2GRAY)
    lsvg, targets = _label_svg(svg)
    boxes = _boxes_from_ids(_raster(lsvg))

    staff, sym, heads = [], [], []
    for i, (kind, glyph, ref) in enumerate(targets, start=1):
        b = boxes.get(i)
        if b is None:
            continue
        if kind == "staff":
            staff.append(b)
        elif kind == "barline":
            sym.append((*b, SYMBOL_INDEX["barline"]))
        elif kind == "dot":
            sym.append((*b, SYMBOL_INDEX["augmentationDot"]))
        elif glyph in GLYPH:
            sym.append((*b, SYMBOL_INDEX[GLYPH[glyph]]))
            if kind == "notehead" and ref and ref[0] == "n":   # melody (staff 1) heads; lower voices are "v<s>n<k>"
                heads.append((int(ref[1:]), b))
    pitched = {k: n for k, n in enumerate(m.notes) if n[0] is not None}
    notes = []
    for k, b in sorted(heads):
        midi, ql, dotted = pitched[k]
        base = ql / 1.5 if dotted else ql
        typ = {4.0: "whole", 2.0: "half", 1.0: "quarter", 0.5: "eighth", 0.25: "sixteenth"}[base]
        notes.append({"x": (b[0] + b[2]) / 2, "y": (b[1] + b[3]) / 2, "midi": midi, "type": typ,
                      "dotted": dotted, "spacing": spacing})
    staff = _merge_staff_segments(staff, spacing)
    grey = _pencil(grey, notes, staff, spacing, rng, pencil_p)
    return grey, staff, np.array(sym, dtype=np.float32).reshape(-1, 5), notes


def _merge_staff_segments(segs, spacing):
    """Verovio draws one g.staff per measure; segments of one staff share their vertical extent."""
    out = []
    for x0, y0, x1, y1 in sorted(segs, key=lambda b: (b[1], b[0])):
        for o in out:
            if abs(o[1] - y0) < spacing / 2 and abs(o[3] - y1) < spacing / 2:
                o[0], o[1], o[2], o[3] = min(o[0], x0), min(o[1], y0), max(o[2], x1), max(o[3], y1)
                break
        else:
            out.append([x0, y0, x1, y1])
    out = np.array(out, dtype=np.float32).reshape(-1, 4)
    return out[np.argsort(out[:, 1])]


def _pencil(img, notes, staff, spacing, rng, p=0.2):
    """Children's pencilled note names near a share p of notes (not labelled)."""
    img = img.copy()
    for n in notes:
        if rng.random() >= p:
            continue
        st = next((s for s in staff if s[1] - 3 * spacing <= n["y"] <= s[3] + 3 * spacing), None)
        if st is None:
            continue
        above = rng.random() < 0.5
        y = st[1] - rng.uniform(1.0, 2.5) * spacing if above else st[3] + rng.uniform(1.8, 3.0) * spacing
        x = n["x"] + rng.uniform(-0.6, 0.2) * spacing
        scale = spacing / 22 * rng.uniform(0.9, 1.4)
        tone = rng.randint(70, 150)
        cv2.putText(img, rng.choice(PENCIL), (int(x), int(y)), cv2.FONT_HERSHEY_SCRIPT_SIMPLEX, scale, tone,
                    rng.choice([1, 1, 2]), cv2.LINE_AA)
    return img

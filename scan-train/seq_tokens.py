"""Token sequences for the sequence arm (CRNN-CTC on staff strips).

A staff reads left to right as tokens: n<midi>_<type>[.] for a note, r_<type>[.] for a rest, bar for a bar
line. Clefs, key and time signatures are not tokens: the model reads absolute pitch, so it must learn the key
from the strip. CPMS 32nd notes map to sixteenth (rare; they stay errors in the evaluation), fermatas keep
their base type, grace notes and ties are dropped.
"""
import re

from classes import NOTE_TYPES, SYMBOL_CLASSES, SYMBOL_INDEX
from convert_cpms import parse_token
from melody import bars

MIDI_LO, MIDI_HI = 55, 90
BEATS = {"whole": 4.0, "half": 2.0, "quarter": 1.0, "eighth": 0.5, "sixteenth": 0.25}
VOCAB = (["bar"] + [f"r_{t}{d}" for t in NOTE_TYPES for d in ("", ".")]
         + [f"n{m}_{t}{d}" for m in range(MIDI_LO, MIDI_HI + 1) for t in NOTE_TYPES for d in ("", ".")])
INDEX = {t: i + 1 for i, t in enumerate(VOCAB)}       # 0 is the CTC blank
REST_TYPE = {"restWhole": "whole", "restHalf": "half", "restQuarter": "quarter", "rest8th": "eighth", "rest16th": "sixteenth"}
_REST = re.compile(r"^rest-([a-z_]+?)(\.{0,2})(_fermata)?$")
_GLUED = re.compile(r"(?<=\S)(?<!grace)(?=note-[A-G])")


def _type_of(ql, dotted):
    base = ql / 1.5 if dotted else ql
    return {4.0: "whole", 2.0: "half", 1.0: "quarter", 0.5: "eighth", 0.25: "sixteenth"}[base]


def note_token(midi, typ, dotted):
    return f"n{midi}_{typ}{'.' if dotted else ''}"


def melody_tokens(m):
    out = []
    for bar in bars(m):
        for midi, ql, dotted in bar:
            typ = _type_of(ql, dotted)
            out.append(f"r_{typ}{'.' if dotted else ''}" if midi is None else note_token(midi, typ, dotted))
        out.append("bar")
    return out


def cpms_tokens(text):
    out = []
    for t in _GLUED.sub(" ", text).split():
        if t == "barline":
            out.append("bar")
            continue
        n = parse_token(t)
        if n:
            typ = "sixteenth" if n["type"] == "thirty_second" else n["type"]
            if typ in BEATS and MIDI_LO <= n["midi"] <= MIDI_HI:
                out.append(note_token(n["midi"], typ, n["dotted"]))
            continue
        r = _REST.match(t)
        if r:
            typ = "sixteenth" if r.group(1) == "thirty_second" else r.group(1)
            if typ in BEATS:
                out.append(f"r_{typ}{'.' if r.group(2) else ''}")
    return out


def tokens_to_notes(tokens):
    """-> [(midi, beats)] for the notes; rests and bar lines carry no output note."""
    out = []
    for t in tokens:
        if t.startswith("n"):
            midi, rest = t[1:].split("_", 1)
            dotted = rest.endswith(".")
            out.append((int(midi), BEATS[rest.rstrip(".")] * (1.5 if dotted else 1.0)))
    return out


def staff_tokens(box, sym, notes, spacing):
    """Tokens of one staff from page labels: notes (midi/type/dotted, centre), rest/dot/bar symbol boxes."""
    x0, y0, x1, y1 = box[:4]
    near = lambda y: y0 - 4 * spacing <= y <= y1 + 4 * spacing
    ev = [((n["x"]), note_token(n["midi"], n["type"], n["dotted"])) for n in notes if near(n["y"])]
    dots = [s for s in sym if int(s[4]) == SYMBOL_INDEX["augmentationDot"]]
    for s in sym:
        name = SYMBOL_CLASSES[int(s[4])]
        cx, cy = (s[0] + s[2]) / 2, (s[1] + s[3]) / 2
        if not (y0 - spacing <= cy <= y1 + spacing):
            continue
        if name == "barline":
            ev.append((cx, "bar"))
        elif name in REST_TYPE:
            dotted = any(s[2] - 0.2 * spacing < (d[0] + d[2]) / 2 < s[2] + 1.6 * spacing
                         and abs((d[1] + d[3]) / 2 - cy) < 1.2 * spacing for d in dots)
            ev.append((cx, f"r_{REST_TYPE[name]}{'.' if dotted else ''}"))
    return [t for _, t in sorted(ev, key=lambda e: e[0])]

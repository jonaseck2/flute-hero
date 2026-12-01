"""CPMS semantic labels -> note sequences.

CPMS line images carry a token sequence (e.g. "note-F#4_quarter") but no note positions, so CPMS
feeds sequence-level evaluation (Liu et al. definitions), not box training.

Usage: python convert_cpms.py RAW_CPMS_DIR OUT_DIR
Writes OUT_DIR/sequences-{train,test}.json: [{id, image, tokens, notes: [{midi, type, dotted}]}].
"""
import json
import os
import re
import sys
from collections import Counter

_STEP = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
_NOTE = re.compile(r"^note-([A-G])(#{1,2}|b{1,2})?(-?\d)_([a-z_]+?)(\.{0,2})$")


def parse_token(tok):
    """'note-F#4_quarter' -> {'midi': 66, 'type': 'quarter', 'dotted': False}; non-notes -> None."""
    m = _NOTE.match(tok)
    if not m:
        return None
    step, acc, octave, kind, dots = m.groups()
    kind = kind.removesuffix("_fermata")
    shift = (acc or "").count("#") - (acc or "").count("b")
    midi = 12 * (int(octave) + 1) + _STEP[step] + shift
    return {"midi": midi, "type": kind, "dotted": len(dots) > 0}


_GLUED = re.compile(r"(?<=\S)(?<!grace)(?=note-[A-G])")  # one CPMS label lacks a space between notes


def parse_sequence(text):
    text = _GLUED.sub(" ", text)
    return [n for n in (parse_token(t) for t in text.split()) if n]


def load_split(raw, split):
    base = os.path.join(raw, "semantic", split)
    items, unlabelled = [], []
    for name in sorted(os.listdir(base)):
        d = os.path.join(base, name)
        img = next((f for f in os.listdir(d) if f.lower().endswith((".jpg", ".jpeg", ".png"))), None)
        label = os.path.join(d, name + ".semantic")
        if not os.path.exists(label):  # e.g. training/91103007-9 ships an image without a label
            unlabelled.append(name)
            continue
        text = open(label).read()
        items.append({"id": name, "image": os.path.join(d, img) if img else None,
                      "tokens": text.split(), "notes": parse_sequence(text)})
    if unlabelled:
        print(f"{split}: skipped {len(unlabelled)} item(s) with no .semantic label: {unlabelled}")
    return items


def main(raw, out_dir):
    os.makedirs(out_dir, exist_ok=True)
    for split, out in (("training", "train"), ("test", "test")):
        items = load_split(raw, split)
        json.dump(items, open(os.path.join(out_dir, f"sequences-{out}.json"), "w"))
        notes = [n for it in items for n in it["notes"]]
        unparsed = Counter(t.split("-")[0] for it in items for t in it["tokens"]
                           if t.startswith("note-") and not parse_token(t))
        types = Counter(n["type"] + ("." if n["dotted"] else "") for n in notes)
        print(f"{out}: {len(items)} line images, {len(notes)} notes, "
              f"missing images {sum(1 for i in items if not i['image'])}, unparsed note tokens {sum(unparsed.values())}")
        print("  types:", dict(sorted(types.items())))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])

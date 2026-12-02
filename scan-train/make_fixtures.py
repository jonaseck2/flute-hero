"""Robustness fixtures (plan Task 6) from held-out melodies (seeds >= 1,000,000; training used 0..4999).

Usage: python make_fixtures.py OUT_DIR       (normally ~/flute-hero-private/fixtures/robust)
Per melody k (0..9), three pages:
  k-flat     clean render, no lyrics, chords or pencil
  k-rot      the same render through camera() with the rotation forced to 8 deg (+ perspective, blur ...)
  k-text     clean render with lyrics on every system, chord symbols, and pencil letters near half the notes
Plus m0..m2: 3-staff systems (voicesPerSystem 3); the melody is the top staff.
Each page: <name>.gray, <name>.dim ("w h") and <name>.json {key_fifths, time_sig, voices, notes:[[midi|null, quarter_len, dotted]]}.
"""
import json
import os
import sys

import numpy as np

from augment import camera
from melody import random_melody
from render import render_page


def save(out, name, img, m, voices=1):
    open(f"{out}/{name}.gray", "wb").write(np.ascontiguousarray(img, np.uint8).tobytes())
    open(f"{out}/{name}.dim", "w").write(f"{img.shape[1]} {img.shape[0]}")
    json.dump({"key_fifths": m.key_fifths, "time_sig": list(m.time_sig), "voices": voices,
               "notes": [list(n) for n in m.notes]}, open(f"{out}/{name}.json", "w"))


def main(out):
    os.makedirs(out, exist_ok=True)
    for k in range(10):
        seed = 1_000_000 + k
        m = random_melody(seed)
        clean, staff, sym, notes = render_page(m, seed, lyrics_p=0, chords_p=0, pencil_p=0)
        save(out, f"{k}-flat", clean, m)
        rot, _ = camera(clean, staff, seed=seed, rotation=8.0)
        save(out, f"{k}-rot", rot, m)
        text, *_ = render_page(m, seed, lyrics_p=1, chords_p=1, pencil_p=0.5)
        save(out, f"{k}-text", text, m)
    for k in range(3):
        seed = 2_000_000 + k
        m = random_melody(seed)
        img, staff, *_ = render_page(m, seed, lyrics_p=0, chords_p=0, pencil_p=0, voices=3)
        save(out, f"m{k}", img, m, voices=3)
        print(f"m{k}: staves {len(staff)}")
    print("fixtures in", out, len(os.listdir(out)), "files")


if __name__ == "__main__":
    main(sys.argv[1])

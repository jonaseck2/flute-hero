"""Random soprano-recorder melodies for synthetic sheets.

A note is (midi | None, quarter_len, dotted). quarter_len is the full length including the dot;
None is a rest. Every bar sums exactly to the time signature.
"""
import random
from dataclasses import dataclass

MIDI_LO, MIDI_HI = 60, 86          # C4..D6, soprano recorder written range
MAJOR = (0, 2, 4, 5, 7, 9, 11)
# (quarter_len, dotted): whole, dotted half, half, dotted quarter, quarter, dotted eighth, eighth, sixteenth
LENGTHS = [(4.0, False), (3.0, True), (2.0, False), (1.5, True), (1.0, False), (0.75, True), (0.5, False), (0.25, False)]
WEIGHTS_SIMPLE = [1, 1, 3, 1.5, 6, 0.7, 6, 2]
WEIGHTS_68 = [0, 2, 0.5, 4, 3, 1, 6, 1]


@dataclass
class Melody:
    key_fifths: int
    time_sig: tuple
    notes: list

    @property
    def bar_len(self):
        return self.time_sig[0] * 4 / self.time_sig[1]


def bars(m):
    out, cur, acc = [], [], 0.0
    for n in m.notes:
        cur.append(n)
        acc += n[1]
        if abs(acc - m.bar_len) < 1e-9:
            out.append(cur)
            cur, acc = [], 0.0
    if cur:
        out.append(cur)
    return out


def head_class(note):
    """Notehead symbol class for a note: whole, half (incl. dotted half) or black."""
    base = note[1] / 1.5 if note[2] else note[1]
    return "noteheadWhole" if base >= 4 else "noteheadHalf" if base >= 2 else "noteheadBlack"


def scale_pitches(key_fifths):
    tonic = (key_fifths * 7) % 12
    pcs = {(tonic + s) % 12 for s in MAJOR}
    return [p for p in range(MIDI_LO, MIDI_HI + 1) if p % 12 in pcs], pcs


def random_melody(seed: int) -> Melody:
    rng = random.Random(seed)
    key = rng.randint(-2, 2)
    ts = rng.choice([(2, 4), (3, 4), (4, 4), (6, 8)])
    nbars = rng.randint(8, 16)
    m = Melody(key, ts, [])
    pool, pcs = scale_pitches(key)
    idx = rng.choice([i for i, p in enumerate(pool) if 64 <= p <= 76])
    weights = WEIGHTS_68 if ts == (6, 8) else WEIGHTS_SIMPLE
    for _ in range(nbars):
        rem = m.bar_len
        while rem > 1e-9:
            opts = [(o, w) for o, w in zip(LENGTHS, weights) if o[0] <= rem + 1e-9 and w > 0]
            (ql, dotted), = rng.choices([o for o, _ in opts], [w for _, w in opts])
            rem -= ql
            if rng.random() < 0.08:
                m.notes.append((None, ql, dotted))
                continue
            step = rng.choices([-2, -1, 0, 1, 2, -3, 3, -4, 4], [3, 6, 2, 6, 3, 1, 1, 0.5, 0.5])[0]
            idx += step
            if idx < 0 or idx >= len(pool):
                idx -= 2 * step
            idx = max(0, min(len(pool) - 1, idx))
            midi = pool[idx]
            if rng.random() < 0.05:  # chromatic neighbour, spelled sharp in sharp keys, flat in flat keys
                alt = midi + (1 if key >= 0 else -1)
                if MIDI_LO <= alt <= MIDI_HI and alt % 12 not in pcs:
                    midi = alt
            m.notes.append((midi, ql, dotted))
    return m

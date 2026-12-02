"""Sheet-scanner e2e fixtures: a library song rendered with Verovio, as a clean page or a photo-like page.

Usage: npx tsx scripts/dump-library-song.ts <id> > song.json
       python render_fixture.py song.json OUT.png|OUT.jpg [--photo]
--photo: through augment.camera() with a forced 3 degree turn (paper tint, perspective, blur, noise), saved as JPEG.
Library songs are public domain and the render is ours, so the fixtures may live in the repo (e2e/fixtures/).
"""
import json
import sys

import cv2

from augment import camera
from melody import Melody
from render import render_page

DOTTED = {3.0, 1.5, 0.75}


def library_to_melody(song):
    notes, t = [], 0.0
    for n in sorted(song["notes"], key=lambda n: n["beat"]):
        if n["beat"] > t + 1e-9:                      # a gap is a rest
            notes.append((None, n["beat"] - t, (n["beat"] - t) in DOTTED))
        notes.append((n["midi"], n["beats"], n["beats"] in DOTTED))
        t = n["beat"] + n["beats"]
    if song["pickupBeats"]:
        raise SystemExit("render_page has no pickup bars; choose a song without a pickup")
    return Melody(song["keySig"], tuple(song["timeSig"]), notes)


def main(src, out, photo):
    m = library_to_melody(json.load(open(src)))
    seed = 4242
    page, staff, _, notes = render_page(m, seed, lyrics_p=0, chords_p=0, pencil_p=0)
    if photo:
        page, _ = camera(page, staff, seed=seed, rotation=3.0)
        cv2.imwrite(out, page, [cv2.IMWRITE_JPEG_QUALITY, 85])
    else:
        cv2.imwrite(out, page, [cv2.IMWRITE_PNG_COMPRESSION, 9])
    print(out, page.shape, "staves", len(staff), "heads", len(notes))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], "--photo" in sys.argv[3:])

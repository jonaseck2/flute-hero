import pytest

from melody import bars, random_melody
from render import render_page
from seq_tokens import VOCAB, cpms_tokens, melody_tokens, staff_tokens, tokens_to_notes


def test_cpms_tokens_map_notes_rests_bars_and_drop_the_rest():
    seq = ("clef-G2 keySignature-GM timeSignature-3/4 note-G4_half note-G4_eighth barline rest-eighth "
           "note-D5_half. tie note-F#4_thirty_second gracenote-A4_eighth note-B4_quarter_fermata")
    assert cpms_tokens(seq) == ["n67_half", "n67_eighth", "bar", "r_eighth", "n74_half.", "n66_sixteenth", "n71_quarter"]


def test_tokens_to_notes_gives_midi_and_beats_and_skips_rests():
    assert tokens_to_notes(["n67_half.", "bar", "r_quarter", "n69_eighth", "n71_sixteenth."]) == [
        (67, 3.0), (69, 0.5), (71, 0.375)]


def test_vocab_anchors():
    """Same anchors as tests/scan2/seq.test.ts: the ONNX output index depends on this order."""
    assert len(VOCAB) == 371
    assert [VOCAB[i] for i in (0, 1, 2, 11, 370)] == ["bar", "r_whole", "r_whole.", "n55_whole", "n90_sixteenth."]


def test_every_token_is_in_the_vocabulary():
    assert all(t in VOCAB for t in ["n55_whole", "n90_sixteenth.", "r_half.", "bar"])
    assert len(VOCAB) == len(set(VOCAB))


@pytest.mark.parametrize("seed", [0, 1, 2, 7])
def test_staff_tokens_from_a_render_equal_the_melody(seed):
    m = random_melody(seed)
    img, staff, sym, notes = render_page(m, seed)
    sp = notes[0]["spacing"]
    got = [t for box in staff for t in staff_tokens(box, sym, notes, sp)]
    assert got == melody_tokens(m)
    assert got.count("bar") == len(bars(m))

from classes import SYMBOL_CLASSES, SYMBOL_INDEX
from convert_deepscores import convert
from convert_cpms import parse_token, parse_sequence

# Minimal DeepScoresV2-shaped sample. cat_id is [deepscores id, muscima++ id]; slot 0 is used.
CATS = {
    "25": {"name": "noteheadBlackOnLine", "annotation_set": "deepscores"},
    "27": {"name": "noteheadBlackInSpace", "annotation_set": "deepscores"},
    "42": {"name": "stem", "annotation_set": "deepscores"},
    "1": {"name": "brace", "annotation_set": "deepscores"},
    "135": {"name": "staff", "annotation_set": "deepscores"},
    "208": {"name": "staff", "annotation_set": "muscima++"},
}


def ds(images, annotations):
    return {"categories": CATS, "images": images, "annotations": annotations}


def ann(box, cat, img="1"):
    return {"a_bbox": box, "cat_id": [cat, "208"], "img_id": img}


def sample():
    images = [{"id": 1, "filename": "a.png", "width": 400, "height": 300, "ann_ids": ["10", "11", "12"]}]
    anns = {
        "10": ann([10.0, 20.0, 30.0, 40.0], "25"),   # noteheadBlackOnLine
        "11": ann([50.0, 60.0, 70.0, 90.0], "27"),   # noteheadBlackInSpace
        "12": ann([5.0, 5.0, 8.0, 80.0], "42"),      # stem: dropped
    }
    return ds(images, anns)


def test_deepscores_maps_classes():
    coco = convert(sample(), "symbol")
    names = [c["name"] for c in coco["categories"]]
    assert names == SYMBOL_CLASSES
    boxes = coco["annotations"]
    assert len(boxes) == 2  # stem dropped
    assert {b["category_id"] for b in boxes} == {SYMBOL_INDEX["noteheadBlack"]}
    assert boxes[0]["bbox"] == [10.0, 20.0, 20.0, 20.0]  # x, y, w, h from x0, y0, x1, y1


def test_deepscores_staff_boxes():
    images = [{"id": 1, "filename": "a.png", "width": 400, "height": 300, "ann_ids": ["1", "2"]}]
    anns = {
        "1": ann([93.0, 164.0, 1866.0, 231.0], "135"),  # one staff annotation = one staff box
        "2": ann([0.0, 0.0, 10.0, 300.0], "1"),          # brace is not a staff
    }
    coco = convert(ds(images, anns), "staff")
    assert [c["name"] for c in coco["categories"]] == ["staff"]
    assert len(coco["annotations"]) == 1
    assert coco["annotations"][0]["bbox"] == [93.0, 164.0, 1773.0, 67.0]


def test_cpms_parses_note():
    assert parse_token("note-F#4_quarter") == {"midi": 66, "type": "quarter", "dotted": False}
    assert parse_token("note-D5_half.") == {"midi": 74, "type": "half", "dotted": True}
    assert parse_token("note-Bb3_eighth") == {"midi": 58, "type": "eighth", "dotted": False}
    assert parse_token("barline") is None
    assert parse_token("gracenote-A3_eighth") is None


def test_cpms_fermata_keeps_base_type():
    assert parse_token("note-G4_half_fermata") == {"midi": 67, "type": "half", "dotted": False}


def test_cpms_splits_glued_tokens_but_not_grace_notes():
    # CPMS test data has one label with a missing space between two notes
    seq = "note-C#5_thirty_secondnote-B4_sixteenth gracenote-A3_eighth"
    assert [(n["midi"], n["type"]) for n in parse_sequence(seq)] == [(73, "thirty_second"), (71, "sixteenth")]


def test_cpms_sequence_keeps_order_and_skips_non_notes():
    seq = "clef-G2 keySignature-GM note-G4_half barline note-A4_sixteenth rest-eighth"
    notes = parse_sequence(seq)
    assert [(n["midi"], n["type"]) for n in notes] == [(67, "half"), (69, "sixteenth")]

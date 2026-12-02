"""Class vocabulary shared by every scan-train tool. The ONNX output index depends on the order."""

SYMBOL_CLASSES = [
    "noteheadBlack", "noteheadHalf", "noteheadWhole",
    "restWhole", "restHalf", "restQuarter", "rest8th", "rest16th",
    "accidentalSharp", "accidentalFlat", "accidentalNatural",
    "augmentationDot", "barline", "clefG",
    "timeSig2", "timeSig3", "timeSig4", "timeSig6", "timeSig8",
]
SYMBOL_INDEX = {n: i for i, n in enumerate(SYMBOL_CLASSES)}

NOTE_TYPES = ["whole", "half", "quarter", "eighth", "sixteenth"]

# DeepScoresV2 category name (deepscores set, slot 0 of cat_id) -> SYMBOL_CLASSES name.
# Anything not listed is dropped (stems, beams, slurs, dynamics ...).
# DeepScoresV2 has no barline category at all: barline is learned from synthetic renders only.
DS2_TO_SYMBOL = {
    "noteheadBlackOnLine": "noteheadBlack", "noteheadBlackInSpace": "noteheadBlack",
    "noteheadHalfOnLine": "noteheadHalf", "noteheadHalfInSpace": "noteheadHalf",
    "noteheadWholeOnLine": "noteheadWhole", "noteheadWholeInSpace": "noteheadWhole",
    "restWhole": "restWhole", "restHalf": "restHalf", "restQuarter": "restQuarter",
    "rest8th": "rest8th", "rest16th": "rest16th",
    "accidentalSharp": "accidentalSharp", "accidentalFlat": "accidentalFlat",
    "accidentalNatural": "accidentalNatural",
    "augmentationDot": "augmentationDot", "clefG": "clefG",
    "timeSig2": "timeSig2", "timeSig3": "timeSig3", "timeSig4": "timeSig4",
    "timeSig6": "timeSig6", "timeSig8": "timeSig8",
}
DS2_STAFF = "staff"  # one annotation per staff already (14,496 in train), no line assembly needed

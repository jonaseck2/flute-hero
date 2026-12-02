// Class vocabulary: the order is the ONNX output index. Twin of scan-train/classes.py.
export const SYMBOL_CLASSES = [
  'noteheadBlack', 'noteheadHalf', 'noteheadWhole',
  'restWhole', 'restHalf', 'restQuarter', 'rest8th', 'rest16th',
  'accidentalSharp', 'accidentalFlat', 'accidentalNatural',
  'augmentationDot', 'barline', 'clefG',
  'timeSig2', 'timeSig3', 'timeSig4', 'timeSig6', 'timeSig8',
] as const;

export const NOTE_TYPES = ['whole', 'half', 'quarter', 'eighth', 'sixteenth'] as const;

/** Length in beats (quarter = 1) of each NOTE_TYPES entry. */
export const NOTE_TYPE_BEATS = [4, 2, 1, 0.5, 0.25] as const;

// Pairs of sounding notes whose partials overlap, so one microphone cannot tell them apart.
const hz = (m: number): number => 440 * 2 ** ((m - 69) / 12);

/** Unison, octave, twelfth, two octaves, and seconds below 400 Hz (sounding MIDI). */
export function isCollision(a: number, b: number): boolean {
  const iv = Math.abs(a - b);
  if (iv === 0 || iv === 12 || iv === 19 || iv === 24) return true;
  return (iv === 1 || iv === 2) && hz(Math.min(a, b)) < 400;
}

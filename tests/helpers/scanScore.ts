// Scores a scanned song against the song it was rendered from, for the closed-loop scanner e2e.
// Notes are aligned in order by pitch (longest common subsequence), so one extra or missing note costs
// one note, not every note after it.
type N = { midi: number; beats: number };

export type ScanScore = { pitch: number; length: number; matched: number; expected: number; read: number };

export function scoreScan(read: N[], expected: N[]): ScanScore {
  const m = read.length, n = expected.length;
  const L = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      L[i]![j] = read[i]!.midi === expected[j]!.midi ? L[i + 1]![j + 1]! + 1 : Math.max(L[i + 1]![j]!, L[i]![j + 1]!);
    }
  }
  let i = 0, j = 0, sameLen = 0;
  while (i < m && j < n) {
    if (read[i]!.midi === expected[j]!.midi) {
      if (Math.abs(read[i]!.beats - expected[j]!.beats) < 1e-6) sameLen++;
      i++; j++;
    } else if (L[i + 1]![j]! >= L[i]![j + 1]!) i++;
    else j++;
  }
  const matched = L[0]![0]!;
  return { pitch: n ? matched / n : 0, length: matched ? sameLen / matched : 0, matched, expected: n, read: m };
}

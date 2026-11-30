// npm run poly:verify -- <dir>            verify every <name>.wav + <name>.json pair in <dir>
// npm run poly:verify -- --synth <dir>    write synthetic pairs into <dir> first, then verify them
import { mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';
import { LIBRARY } from '../src/library/songs';
import { buildTake, type Sidecar, type TakeKind } from '../src/poly/takes';
import { simulateRecording } from '../src/poly/simulate';
import { judge, verify, PASS, type VerifyReport } from '../src/poly/verify';
import { decodeWav, encodeWav16 } from '../src/poly/wav';

const args = process.argv.slice(2);
const synth = args[0] === '--synth';
const dir = synth ? args[1] : args[0];
if (!dir) {
  console.error('usage: npm run poly:verify -- <dir>   |   npm run poly:verify -- --synth <dir>');
  process.exit(2);
}

if (synth) {
  mkdirSync(dir, { recursive: true });
  const song = LIBRARY.find((s) => s.id === 'blinka-lilla-stjarna')!;
  const kinds: [TakeKind, Parameters<typeof simulateRecording>[1]][] = [
    ['S1', { seed: 11, delayMs: 38 }],
    ['S2-10', { seed: 12, delayMs: 41 }],
    ['S2-3', { seed: 13, delayMs: 40 }],
    ['S2-0', { seed: 14, delayMs: 43 }],
    ['S2x', { seed: 15, delayMs: 39 }],
    ['D1', { seed: 16 }],
    ['D2', { seed: 17, amp: { alto: 0.12 * 10 ** (-12 / 20) } }],
    ['W-solo', { seed: 18 }],
    ['W-band', { seed: 19 }],
    ['W-duet', { seed: 20 }],
  ];
  for (const [kind, o] of kinds) {
    const { samples, sidecar } = simulateRecording(buildTake(kind, { song }), o);
    writeFileSync(join(dir, `synth-${kind}.wav`), encodeWav16(samples, sidecar.sampleRate));
    writeFileSync(join(dir, `synth-${kind}.json`), JSON.stringify(sidecar, null, 1));
  }
  console.log(`wrote ${kinds.length} synthetic pairs to ${dir}`);
}

const f = (v: number | null, d = 1) => (v === null || Number.isNaN(v) ? '–' : v.toFixed(d));
const rows: { file: string; sc: Sidecar; r: VerifyReport; pass: boolean; info: boolean; failed: string[] }[] = [];
for (const name of readdirSync(dir).filter((n) => n.endsWith('.json')).sort()) {
  const wavPath = join(dir, name.replace(/\.json$/, '.wav'));
  if (!existsSync(wavPath)) {
    console.warn(`skip ${name}: no matching .wav`);
    continue;
  }
  const sc = JSON.parse(readFileSync(join(dir, name), 'utf8')) as Sidecar;
  const wav = decodeWav(new Uint8Array(readFileSync(wavPath)));
  const r = verify(wav.samples, wav.sampleRate, sc);
  const j = judge(r, sc);
  rows.push({ file: basename(name, '.json'), sc, r, pass: j.pass, info: j.info, failed: j.checks.filter((c) => !c.pass).map((c) => c.name) });
}

const head = ['take', 'file', 'delay ms', 'credited %', 'false wrong %', 'wrong flagged %', 'undecidable %', 'onset med/p95 ms', 'jitter ms', 'band−player dB', 'ms/frame p95', 'result'];
const table = rows.map(({ file, sc, r, pass, info, failed }) => [
  sc.take,
  file,
  f(r.chirpDelayMs),
  f(r.creditedPct),
  f(r.falseWrongPct),
  f(r.wrongFlagPct),
  f(r.undecidablePct),
  `${f(r.onsetMedianMs, 0)}/${f(r.onsetP95Ms, 0)}`,
  f(r.bandDelayJitterMs, 2),
  f(r.bandMinusPlayerDb),
  f(r.msPerFrameP95, 3),
  (info ? 'INFO ' : '') + (pass ? 'PASS' : `FAIL (${failed.join(', ')})`),
]);
const widths = head.map((h, i) => Math.max(h.length, ...table.map((row) => row[i]!.length)));
const line = (cells: string[]) => '| ' + cells.map((c, i) => c.padEnd(widths[i]!)).join(' | ') + ' |';
console.log(line(head));
console.log('|' + widths.map((w) => '-'.repeat(w + 2)).join('|') + '|');
table.forEach((row) => console.log(line(row)));

// Notes behind a FAIL: correct notes not credited, and scripted wrong notes not flagged.
for (const { file, r, pass, sc } of rows) {
  if (pass) continue;
  const bad = r.notes.filter((n) => (n.scriptedWrong ? n.verdict !== 'wrong' && !n.collision : n.verdict !== 'hit'));
  if (!bad.length) continue;
  const t0 = r.chirpSample / sc.sampleRate;
  console.log(`\n${file}: ${bad.length} notes to check by ear (WAV time = sweep at ${t0.toFixed(2)} s + note time)`);
  for (const n of bad.slice(0, 12)) console.log(`  ${n.part} midi ${n.midi}${n.scriptedWrong ? ` (played ${n.play})` : ''} at ${n.t.toFixed(2)} s: ${n.verdict}, salience ${n.salienceDb.toFixed(0)} dB vs threshold ${n.thresholdDb.toFixed(0)} dB`);
}

// Calibrated band delay across takes on one device: spread must be ≤ 10 ms.
const byUa = new Map<string, number[]>();
for (const { sc, r } of rows) if (r.chirpDelayMs !== null && !sc.aec) byUa.set(sc.ua, [...(byUa.get(sc.ua) ?? []), r.chirpDelayMs]);
for (const [ua, d] of byUa) {
  const spread = Math.max(...d) - Math.min(...d);
  const ok = d.length < 2 ? 'need ≥ 2 takes' : spread <= PASS.jitterMs ? 'PASS' : 'FAIL';
  console.log(`delay spread over ${d.length} takes = ${spread.toFixed(1)} ms (limit ${PASS.jitterMs}) ${ok}   [${ua.slice(0, 70)}]`);
}

// What the results decide (research section 6).
const res = (k: string) => rows.filter((x) => x.sc.take === k);
const allPass = (k: string) => res(k).length > 0 && res(k).every((x) => x.pass);
const anyRun = (k: string) => res(k).length > 0;
console.log('\nDecisions:');
if (anyRun('S2-10')) {
  if (!allPass('S2-10')) console.log('- Band at −10 dB FAILS: the band needs headphones.');
  else if (anyRun('S2-3') && !allPass('S2-3')) console.log('- Band passes only at −10 dB: cap the band volume at −10 dB.');
  else console.log('- Band passes at −10 dB' + (allPass('S2-3') ? ' and −3 dB' : '') + (allPass('S2-0') ? ' and 0 dB' : '') + '.');
}
if (anyRun('D1')) console.log(allPass('D1') ? '- Duet interval set passes: score both players at once.' : '- Duet interval set FAILS: ship duets as call-and-response.');
if (anyRun('D2')) console.log(allPass('D2') ? '- Far player passes.' : '- Far player FAILS: add a "move closer" prompt and record D2 again.');
for (const k of ['W-solo', 'W-band', 'W-duet']) if (anyRun(k)) console.log(`- ${k}: wrong notes ${allPass(k) ? 'flagged well enough' : 'NOT flagged well enough'}.`);
if (anyRun('S2x') && anyRun('S2-3')) {
  const a = res('S2-3')[0]!.r;
  const b = res('S2x')[0]!.r;
  console.log(`- Harmonizer rules: rules on judge ${f(100 - a.undecidablePct)} % of notes (credited ${f(a.creditedPct)} %), rules off judge ${f(100 - b.undecidablePct)} % (credited ${f(b.creditedPct)} %).`);
}
if (anyRun('S3')) console.log(`- Browser echo cancellation (S3): ${allPass('S3') ? 'passes, reconsider the rejection' : 'fails, the rejection stands'}.`);
process.exit(rows.some((x) => !x.pass && !x.info) ? 1 : 0);

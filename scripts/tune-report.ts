// Usage: npm run tune:report -- <folder of name-that-tune JSON files>
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { report, type Answer } from '../src/nameThatTune/quiz';

const dir = process.argv[2];
if (!dir) {
  console.error('Usage: npm run tune:report -- <folder of JSON files>');
  process.exit(1);
}
const answers: Answer[] = [];
for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
  const data = JSON.parse(readFileSync(join(dir, f), 'utf8')) as Answer[];
  answers.push(...data);
}
const r = report(answers);
console.log(`${answers.length} answers from ${new Set(answers.map((a) => a.listener)).size} listeners`);
for (const v of r.versions) {
  const share = v.asked ? `${((100 * v.correct) / v.asked).toFixed(0)}%` : 'n/a';
  console.log(`${v.version.padEnd(9)} asked ${String(v.asked).padStart(3)}  correct ${String(v.correct).padStart(3)}  ${share}`);
}
console.log(`lowest self named correctly by most listeners: ${r.lowestSelf === null ? 'none yet' : r.lowestSelf.toFixed(2)}`);

// Prints one library song as JSON for scan-train/render_fixture.py: npx tsx scripts/dump-library-song.ts <id>
import { LIBRARY } from '../src/library/songs';

const s = LIBRARY.find((x) => x.id === process.argv[2]);
if (!s) throw new Error(`no library song ${process.argv[2]}`);
console.log(JSON.stringify({ id: s.id, title: s.title, timeSig: s.timeSig, keySig: s.keySig, pickupBeats: s.pickupBeats, notes: s.notes }));

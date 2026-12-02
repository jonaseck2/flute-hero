// The project has no @types/node (tsconfig "types": []). The pwa tests read files from disk, so declare
// the three calls they use. Extend here when Task 2's dist test needs more.
declare module 'node:fs' {
  interface Bytes {
    subarray(start: number, end: number): { toString(encoding: string): string };
    readUInt32BE(offset: number): number;
  }
  export function readFileSync(path: string, encoding: 'utf8'): string;
  export function readFileSync(path: string): Bytes;
  export function existsSync(path: string): boolean;
}

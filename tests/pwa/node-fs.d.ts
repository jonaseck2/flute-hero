// The project has no @types/node (tsconfig "types": []). The pwa tests and build/swPlugin.ts use a few
// node calls, so declare only those. Extend here when another one is needed.
declare module 'node:fs' {
  interface Bytes {
    subarray(start: number, end: number): { toString(encoding: string): string };
    readUInt32BE(offset: number): number;
  }
  export function readFileSync(path: string, encoding: 'utf8'): string;
  export function readFileSync(path: string): Bytes;
  export function writeFileSync(path: string, data: string): void;
  export function existsSync(path: string): boolean;
  export function readdirSync(path: string): string[];
  export function statSync(path: string): { isDirectory(): boolean };
}
declare module 'node:crypto' {
  interface Hash {
    update(data: string | Bytes): Hash;
    digest(encoding: 'hex'): string;
  }
  interface Bytes { readUInt32BE(offset: number): number }
  export function createHash(algorithm: string): Hash;
}
declare module 'node:path' {
  export function join(...parts: string[]): string;
  export function resolve(...parts: string[]): string;
}

// tsconfig has `types: []`, so declare the bits of Node the private-fixture tests use.
declare module 'node:fs' {
  export function readFileSync(path: string): Uint8Array;
  export function readFileSync(path: string, enc: 'utf8'): string;
  export function existsSync(path: string): boolean;
}
declare module 'node:os' {
  export function homedir(): string;
}

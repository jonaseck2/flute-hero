// Vite's ?raw suffix imports a file as a string (used by tests that grep source text).
declare module '*?raw' {
  const text: string;
  export default text;
}

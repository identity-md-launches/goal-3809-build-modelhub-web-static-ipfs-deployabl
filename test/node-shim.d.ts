/**
 * The few Node built-ins the tests use. The project does not depend on
 * @types/node (package.json is fixed), so the signatures are declared here.
 */
declare module 'node:fs' {
  export function readFileSync(path: string, encoding: 'utf8'): string;
  export function writeFileSync(path: string, data: string): void;
  export function mkdtempSync(prefix: string): string;
  export function rmSync(path: string, options?: { recursive?: boolean; force?: boolean }): void;
}
declare module 'node:path' {
  export function resolve(...parts: string[]): string;
  export function join(...parts: string[]): string;
}
declare module 'node:os' {
  export function tmpdir(): string;
}
declare module 'node:process' {
  const process: { cwd(): string; env: Record<string, string | undefined> };
  export default process;
}

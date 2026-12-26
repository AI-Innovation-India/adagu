export interface CheckContext {
  secrets?: string[];
  hasName?: (text: string) => boolean;
  manifests?: Map<string, string>[];
}
export const APP_IMAGES: string[];
export function sha256(buf: Uint8Array): string;
export function nameMatcher(names: string[]): (text: string) => boolean;
export function withoutSound(buf: Buffer): Buffer;
export function readList(text: string): string[];
export function checkText(path: string, text: string, ctx?: CheckContext): string[];
export function checkFile(path: string, buf: Buffer, ctx?: CheckContext): string[];

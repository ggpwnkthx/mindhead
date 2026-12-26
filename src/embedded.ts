/**
 * What the compiled binary carries ready-made. From a checkout it's empty
 * and built on demand; scripts/build.ts swaps this module for a filled one.
 */
export interface Embedded {
  guest?: string;
  preview?: string;
  web?: Record<string, { type: string; base64: string }>;
}

export const embedded: Embedded = {};

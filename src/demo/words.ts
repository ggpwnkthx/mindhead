/** The text cut into what matched and what didn't, or nothing when a word is missing. */
export function matches(text: string, words: string[]): { text: string; hit?: boolean }[] | undefined {
  const low = text.toLowerCase();
  if (!words.length || !words.every((w) => low.includes(w))) return undefined;
  const found = words.map((w) => [low.indexOf(w), w.length] as const).sort((a, b) => a[0] - b[0]);
  const parts: { text: string; hit?: boolean }[] = [];
  let at = 0;
  for (const [start, length] of found) {
    if (start < at) continue;
    if (start > at) parts.push({ text: text.slice(at, start) });
    parts.push({ text: text.slice(start, start + length), hit: true });
    at = start + length;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts;
}

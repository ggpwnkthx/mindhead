export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function ago(at: number): string {
  const s = Math.max(0, Math.round((Date.now() - at) / 1000));
  return s < 60 ? "now" : s < 3600 ? `${Math.floor(s / 60)}m` : s < 86400 ? `${Math.floor(s / 3600)}h` : `${Math.floor(s / 86400)}d`;
}
/** The first line, without Markdown's marks, which only make sense when they're rendered. */
export const firstLine = (text: string | undefined) => (text ?? "").trim().split("\n")[0]!.replace(/[*`]+|^#+ |(?<!\w)_|_(?!\w)/g, "");

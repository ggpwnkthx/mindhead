/** The first line of a text, cut to fit. */
export const firstLines = (text: string, max: number) => {
  const line = text.split("\n")[0]!;
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
};

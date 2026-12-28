export const dollars = (x: number) => `$${Number.isInteger(x) ? x : x.toFixed(2).length < String(x).length ? Number(x.toFixed(3)) : x.toFixed(2)}`;
export const contextSize = (context: number) => `${context >= 950_000 ? `${Math.round(context / 100_000) / 10}M` : `${Math.round(context / 1000)}k`} context`;

import { eventId, type ActivityEvent } from "../../src/shared/activity.ts";

/** Pass the demo clock and workspace name for a repeatable session. */
export function activityFixture(now = Date.now(), workspace = "checkout"): ActivityEvent[] {
  const events: ActivityEvent[] = [];
  let at = now - 20 * 60000;
  const next = (ms = 2000) => {
    at += ms;
    return { at, id: eventId(at, workspace + events.length), session: workspace };
  };
  events.push({ ...next(), kind: "start" });
  for (const [file, prompt, change, old, updated] of [
    ["cart.ts", "Fix the empty cart total.", "Use zero as the initial value.", "prices.reduce(sum)", "prices.reduce(sum, 0)"],
    ["tax.ts", "Round tax to cents too.", "Round once after summing.", "total * rate", "Math.round(total * rate)"],
    ["shipping.ts", "Don't charge shipping for pickup.", "Check the delivery method first.", "fee", "pickup ? 0 : fee"],
    ["receipt.ts", "Can we show the discount separately?", "Add a line for the discount.", "subtotal", "subtotal - discount"],
    ["payment.ts", "Guard against a negative charge.", "Clamp the charge at zero.", "amount", "Math.max(0, amount)"],
    ["order.ts", "Make retries safe and run the suite.", "Reuse the order ID on retries.", "randomUUID()", "order.id"],
  ] as const) {
    const start = next(60000);
    events.push({ ...start, kind: "turn-start" }, { ...next(), kind: "person", text: prompt },
      { ...next(), kind: "tool", tool: "search", name: "Grep", title: file, input: file, output: "src/" + file, ok: true, ms: 94 },
      { ...next(), kind: "tool", tool: "read", name: "Read", title: "src/" + file, input: file, output: "return " + old, ok: true, ms: 18 },
      { ...next(), kind: "agent", text: change },
      { ...next(), kind: "tool", tool: "command", name: "Bash", title: "bun test " + file, input: "bun test " + file, output: "1 failed", ok: false, ms: 852 },
      { ...next(15000), kind: "tool", tool: "edit", name: "Edit", title: "src/" + file, input: updated, output: "Modified", ok: true, added: 1, removed: 1, diff: "-return " + old + "\n+return " + updated },
      { ...next(), kind: "tool", tool: "command", name: "Bash", title: "bun test", input: "bun test", output: "48 passed", ok: true, ms: 3210 },
      { ...next(8000), kind: "agent", text: "Updated " + file + ". All 48 tests pass." });
    const end = next();
    events.push({ ...end, kind: "turn-end", ms: end.at - start.at }, { ...next(), kind: "checkpoint", n: events.length, text: "After turn" });
  }
  return events;
}

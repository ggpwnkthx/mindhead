import { eventId, type ActivityEvent, type ToolCall } from "../shared/activity.ts";

type Step<T = ActivityEvent> = T extends ActivityEvent ? Omit<T, "id" | "at" | "session"> : never;

/** A small set of timeline cases that can be served with a fixed demo clock. */
export function timelineFixture(workspace: string, now: number): ActivityEvent[] {
  const events: ActivityEvent[] = [];
  let at = now - 17 * 60_000;
  const add = (step: Step, gap = 2000) => {
    at += gap;
    events.push({ ...step, at, id: eventId(at, `timeline:${events.length}`), session: "timeline" });
  };
  if (workspace === "inventory-sync") return [];
  if (workspace === "search-opencode") {
    add({ kind: "person", text: "Match products by name." });
    add({ kind: "message", by: "mindhead", text: "The agent finished its turn." });
    return events;
  }
  if (workspace !== "checkout-ui") return [];
  const tool = (call: Omit<ToolCall, "kind">) => add({ kind: "tool", ...call });
  add({ kind: "start" });
  add({ kind: "person", text: "Find where checkout charges for pickup." });
  add({ kind: "turn-start" });
  tool({ tool: "search", name: "Grep", title: "pickup", input: "pickup", output: "src/checkout.ts:9", ok: true, ms: 24 });
  tool({ tool: "read", name: "Read", title: "src/checkout.ts", input: '{"file_path":"src/checkout.ts"}', output: "return shippingFee;", ok: true, ms: 12 });
  tool({ tool: "web", name: "WebFetch", title: "Delivery guide", input: "pickup rules", ok: true });
  tool({ tool: "helper", name: "Agent", title: "Check cart tests", input: "Find checkout coverage", ok: true });
  tool({ tool: "plan", name: "TodoWrite", title: "Check shipping", input: "Update shipping rule and run tests", ok: true });
  tool({ tool: "other", name: "Clock", title: "Check local time", input: "", ok: true });
  tool({ tool: "command", name: "Bash", title: "git status --short", input: "git status --short", ok: true, output: "", ms: 15 });
  tool({ tool: "command", name: "Bash", title: "bun test checkout", input: "bun test checkout", output: "Expected 0, received 5\n1 failed", ok: false, ms: 712 });
  add({ kind: "agent", text: "The fee is applied before checkout checks the delivery method." });
  add({ kind: "thinking", length: 40 });
  add({ kind: "question", inboxId: "i_ship", by: "agent", text: "Is pickup also free for international orders?" });
  add({ kind: "answer", inboxId: "i_ship", by: "person", text: "Yes, for every pickup order." });
  add({ kind: "report", inboxId: "i_report", by: "agent", text: "Found the cause in checkout." });
  add({ kind: "turn-end", ms: 85_000 });
  add({ kind: "checkpoint", n: 1, text: "Before editing checkout" });
  add({ kind: "restore", n: 1, text: "" });
  add({ kind: "publish-request", inboxId: "i_publish", by: "agent", text: "Publish the checkout branch." });
  add({ kind: "publish", branch: "checkout-ui", head: "b4c52b2" });
  add({ kind: "task", taskId: "t_checkout", name: "Checkout", state: "running" });
  add({ kind: "signed-out" });
  add({ kind: "exit" });
  add({ kind: "start" }, 60_000);

  // A long history makes the older-page control useful.
  for (let n = 0; n < 105; n++) {
    const toolName = n % 2 === 0 ? "Grep" : "Read";
    tool({ tool: n % 2 === 0 ? "search" : "read", name: toolName, title: "src/checkout.ts", input: "src/checkout.ts", ok: true });
  }
  add({ kind: "turn-start" }, 90_000);
  add({ kind: "person", text: "Make pickup free and run the checkout tests." });
  add({ kind: "note", path: "src/checkout.ts", line: 9, text: "Check pickup before adding the fee." });
  tool({
    tool: "edit", name: "apply_patch", title: "src/checkout.ts", ok: true, added: 2, removed: 1, ms: 36,
    input: "*** Begin Patch\n*** Update File: src/checkout.ts\n-return shippingFee;\n+return pickup ? 0 : shippingFee;\n*** Update File: tests/fixtures/checkout/international-pickup-with-a-very-long-fixture-name.ts\n+expect(pickupFee).toBe(0);\n*** End Patch",
    diff: "-return shippingFee;\n+return pickup ? 0 : shippingFee;",
  });
  tool({ tool: "edit", name: "Edit", title: "src/checkout.ts", input: '{"file_path":"./src/checkout.ts"}', ok: true, added: 1, removed: 0 });
  add({ kind: "checkpoint", n: 2, text: "Keep the pickup change" });
  tool({ tool: "command", name: "Bash", title: "bun test checkout", input: "bun test checkout" });
  return events;
}

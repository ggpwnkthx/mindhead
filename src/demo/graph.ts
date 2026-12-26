import type { Task } from "../shared/types.ts";

/** A long task name that still has to fit in a graph card and in the phone outline. */
export function graphTasks(now: number): Task[] {
  return [{
    id: "t_stock_reconciliation",
    projectId: "p_shop",
    name: "reconcile-inventory-counts-across-warehouses",
    brief: "Compare the storefront inventory with the warehouse reports and list any differences.",
    after: ["inventory-sync"],
    harness: "claude",
    state: "waiting",
    at: now - 30 * 60_000,
  }];
}

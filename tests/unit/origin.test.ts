import { expect, test } from "bun:test";
import { becauseOf, cameFrom, ledTo } from "../../src/shared/origin.ts";
import type { Task } from "../../src/shared/types.ts";

test("a task says what it came from and why, and an earlier one what came from it", () => {
  expect(cameFrom({})).toBe("");
  expect(becauseOf({})).toEqual([]);
  expect(cameFrom({ because: ["cart-service"] })).toBe("Came from cart-service");
  expect(cameFrom({ because: ["cart-service", "payments"], why: " totals were rounded twice " })).toBe("Came from cart-service and payments: totals were rounded twice");
  expect(cameFrom({ because: ["a", "b", "c"] }, 1)).toBe("Came from a and 2 more");
  const tasks = [{ name: "a" }, { name: "b", because: ["a"] }, { name: "c", because: ["b", "a"] }] as Task[];
  expect(ledTo("a", tasks)).toEqual(["b", "c"]);
  expect(ledTo("c", tasks)).toEqual([]);
});

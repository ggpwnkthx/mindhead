import { expect, test } from "bun:test";
import { act } from "react";
import { withView } from "./view-dom.ts";

test("typing in a view reaches React's change handler", async () => {
  let value = "";
  await withView(<textarea onChange={e => { value = e.target.value; }} />, async (host, win) => {
    const field = host.querySelector("textarea")!;
    Object.getOwnPropertyDescriptor(win.HTMLTextAreaElement.prototype, "value")!.set!.call(field, "typed");
    await act(() => { field.dispatchEvent(new win.Event("input", { bubbles: true })); });
    expect(value).toBe("typed");
  });
});

/**
 * A stand-in for the app an agent has running, so that the preview has
 * something to show and its tools something to do: elements that say where they
 * come from, and one of each kind of error.
 *
 * There is no proxy in the demo (core/preview.ts), so the page brings the
 * script itself.
 */

import { previewScript } from "../preview-bundle.ts";
import { PREVIEW_SCRIPT } from "../shared/preview.ts";

/**
 * The proxy knows the windows that may talk to a page. Here any one on this
 * machine may, since there is nothing in it. It has to be there before the
 * page's own scripts, which is what document.write() is still good for.
 */
const TOOLS = `<script>
  // The outermost: this may be in a frame inside of the page.
  const from = [...(location.ancestorOrigins ?? [])].at(-1);
  if (from && /^http:\\/\\/(localhost|127\\.0\\.0\\.1):\\d+$/.test(from)) document.write('<script src="${PREVIEW_SCRIPT}" data-parents="' + from + '"><' + '/script>');
</script>`;

const product = (sku: string, name: string, price: string, line: number) => `
  <article class="product" data-source="src/search/products.ts:${line}:3" data-component="ProductCard"><img src="/img/${sku}.svg" alt=""><h3>${name}</h3><p>${price}</p><button class="buy" data-sku="${sku}">Add to cart</button></article>`;

const page = (title: string, main: string) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title>
${TOOLS}
<style>
  * { box-sizing: border-box }
  body { font: 15px/1.5 system-ui, sans-serif; margin: 0; color: #1a1f24; background: #fff }
  header { display: flex; gap: 12px; align-items: center; padding: 14px 24px; border-bottom: 1px solid #e3e8ec }
  header a { color: inherit; text-decoration: none }
  header input { flex: 1; min-width: 0; padding: 6px 10px; border: 1px solid #c6d0d6; border-radius: 6px }
  main { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 16px; padding: 24px }
  article { border: 1px solid #e3e8ec; border-radius: 10px; padding: 14px }
  article img { display: block; width: 100%; height: 90px; border-radius: 6px; background: #e7eef3; object-fit: cover; margin-bottom: 10px }
  h3 { margin: 0 } article p { margin: 4px 0 10px }
  button { padding: 5px 12px; border: 0; border-radius: 6px; background: #2463eb; color: #fff; font: inherit }
  form { display: grid; gap: 12px; max-width: 420px; grid-column: 1 / -1 }
  label { display: grid; gap: 4px }
  form input { padding: 7px 10px; border: 1px solid #c6d0d6; border-radius: 6px; font: inherit }
  .coupon { display: flex; gap: 8px } .coupon input { flex: 1; min-width: 0 }
  @media (max-width: 560px) { header { flex-wrap: wrap; padding: 12px 16px } header input { order: 3; flex-basis: 100% } main { padding: 16px; grid-template-columns: 1fr 1fr } }
</style></head>
<body><header data-source="src/ui/header.ts:2:14" data-component="Header"><a href="/"><b>Storefront</b></a><input placeholder="Search products" aria-label="Search products"><a href="/checkout" id="cart">2 in your cart</a></header>
<main>${main}</main>
<script src="/src/app.ts"></script></body></html>`;

const SHOP = page("Storefront", `${product("MUG-01", "Enamel mug", "14.00", 4)}${product("BAG-02", "Canvas bag", "22.00", 5)}${product("CAP-03", "Wool cap", "18.00", 6)}`);
const CHECKOUT = page("Checkout · Storefront", `
  <form data-source="src/checkout/form.ts:4:16" data-component="CheckoutForm">
    <label>Email <input name="email" type="email"></label>
    <label>Address <input name="address"></label>
    <div class="coupon"><input name="coupon" aria-label="Coupon" placeholder="Coupon"><button type="button" id="apply">Apply</button></div>
    <button id="pay" data-source="src/checkout/form.ts:8:5" data-component="PayButton">Pay 36.00</button>
  </form>`);

/** At the address its file has in the repository, as a dev server does it. */
const APP = `"use strict";
// What React leaves on its elements while developing.
for (const el of document.querySelectorAll("[data-component]")) {
  const above = el.parentElement.closest("[data-component]");
  el["__reactFiber$demo"] = { type: { displayName: el.dataset.component }, return: { type: { displayName: above ? above.dataset.component : "App" } } };
}
function addToCart(sku) {
  // "stock" is only there for some of the products.
  const stock = { "MUG-01": { left: 4 }, "CAP-03": { left: 0 } }[sku];
  document.getElementById("cart").textContent = (stock.left > 0 ? 3 : 2) + " in your cart";
}
async function applyCoupon(code) {
  const answer = await fetch("/api/coupons/" + encodeURIComponent(code || "NONE"));
  if (!answer.ok) throw new Error("The coupon can't be checked: " + answer.status);
}
function pay(cart) {
  return cart.total.toFixed(2);
}
document.addEventListener("click", (e) => {
  const button = e.target.closest("button");
  if (!button) return;
  e.preventDefault();
  if (button.matches(".buy")) addToCart(button.dataset.sku);
  if (button.id === "apply") applyCoupon(document.querySelector("[name=coupon]").value);
  if (button.id === "pay") pay({ lines: [] });
});
console.warn("price is a number in cents, got a string for %s", "BAG-02");
for (let i = 0; i < 3; i++) console.error("Each row needs a key", { list: "products" });
fetch("/api/recommendations?for=MUG-01").catch(() => {});
`;

const picture = (color: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 90"><rect width="180" height="90" fill="#e7eef3"/><rect x="62" y="17" width="56" height="56" rx="12" fill="${color}"/></svg>`;

const FILES: Record<string, [type: string, body: string]> = {
  "/": ["text/html", SHOP],
  "/checkout": ["text/html", CHECKOUT],
  "/src/app.ts": ["text/javascript", APP],
  "/img/MUG-01.svg": ["image/svg+xml", picture("#4b7f9e")],
  "/img/CAP-03.svg": ["image/svg+xml", picture("#b7704f")],
  // The bag has none, so that a picture is missing.
  "/health.json": ["application/json", '{ "ok": true }'],
};

const answer = (type: string, body: string, status = 200) => new Response(body, { status, headers: { "Content-Type": `${type}; charset=utf-8`, "Cache-Control": "no-store" } });

export function previewServer(): { port: number; dataPort: number; stop(): void } {
  const shop = Bun.serve({
    port: 0, hostname: "127.0.0.1",
    async fetch(req) {
      const { pathname } = new URL(req.url);
      if (pathname === PREVIEW_SCRIPT) return answer("text/javascript", await previewScript());
      if (pathname.startsWith("/api/")) return answer("application/json", '{ "error": "the database is locked" }', pathname.startsWith("/api/coupons/") ? 500 : 404);
      const file = FILES[pathname];
      return file ? answer(...file) : answer("text/plain", "not found", 404);
    },
  });
  // An API: nothing in there can take the script.
  const data = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: () => answer("application/json", '{ "service": "atlas", "orders": 1284, "ok": true }') });
  return { port: shop.port!, dataPort: data.port!, stop: () => { shop.stop(true); data.stop(true); } };
}

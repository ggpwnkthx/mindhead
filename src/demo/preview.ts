/** A stand-in for the app an agent has running, so that the preview tab has something to show. */

const PAGE = `<!doctype html>
<meta charset="utf-8"><title>Storefront</title>
<style>
  body { font: 15px/1.5 system-ui, sans-serif; margin: 0; color: #1a1f24; background: #fff }
  header { display: flex; gap: 12px; align-items: center; padding: 14px 24px; border-bottom: 1px solid #e3e8ec }
  header input { flex: 1; padding: 6px 10px; border: 1px solid #c6d0d6; border-radius: 6px }
  main { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 16px; padding: 24px }
  article { border: 1px solid #e3e8ec; border-radius: 10px; padding: 14px }
  article div { height: 90px; border-radius: 6px; background: #e7eef3; margin-bottom: 10px }
  button { padding: 5px 12px; border: 0; border-radius: 6px; background: #2463eb; color: #fff }
</style>
<header><b>Storefront</b><input placeholder="Search products" aria-label="Search products"><span>2 in your cart</span></header>
<main>
  <article><div></div><h3>Enamel mug</h3><p>14.00</p><button>Add to cart</button></article>
  <article><div></div><h3>Canvas bag</h3><p>22.00</p><button>Add to cart</button></article>
  <article><div></div><h3>Wool cap</h3><p>18.00</p><button>Add to cart</button></article>
</main>`;

export function previewServer() {
  return Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: () => new Response(PAGE, { headers: { "Content-Type": "text/html; charset=utf-8" } }) });
}

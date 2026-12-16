import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { createRequire } from "node:module";

// Render the real grid on the server: no DOM, browser, or implementation mocks.
const bundle = await build({
  stdin: {
    contents: `
      import React from 'react';
      import { renderToStaticMarkup } from 'react-dom/server';
      import { MemoryRouter } from 'react-router-dom';
      import { AdminProductsGrid } from './src/admin/admin-products-grid';
      export function renderGrid(props) {
        return renderToStaticMarkup(React.createElement(MemoryRouter, null,
          React.createElement(AdminProductsGrid, props)));
      }
    `,
    resolveDir: process.cwd(),
    loader: "jsx",
  },
  bundle: true,
  platform: "node",
  format: "cjs",
  define: { "import.meta.env.VITE_PUBLIC_SITE_URL": '"https://store.example"', "process.env.NODE_ENV": '"production"' },
  loader: { ".css": "empty" },
  write: false,
});
const module = { exports: {} };
new Function("require", "module", "exports", bundle.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const { renderGrid } = module.exports;

const product = {
  id: 42,
  title: "Шерстяное пальто",
  display_designer_name: "Designer",
  source_id: 5,
  source_name: "Магазин",
  url: "https://shop.example/item",
  image_count: 0,
  internal_category_names: ["Пальто", "Зима"],
  visibility_status: "visible",
  availability_mode: "by_order",
  orderability_status: "available",
  price_summary: {
    final_display_price: 12000,
    final_currency: "RUB",
    final_has_range: true,
    source_display_price: 100,
    source_currency: "EUR",
    source_has_range: false,
  },
};

function render(overrides = {}) {
  return renderGrid({
    tableLoading: false,
    tableLoadingMore: false,
    tableProducts: [product],
    productsReturnHref: "/admin?tab=products",
    sourceById: new Map(),
    productsSentinelRef: { current: null },
    statusUpdatingProductId: null,
    onUpdateProductStatus: () => {},
    onMarkProductViewed: () => {},
    onMarkProductAgainViewed: () => {},
    ...overrides,
  });
}

test("grid renders product details, prices, statuses and links", () => {
  const html = render();
  for (const text of ["Шерстяное пальто", "Designer", "Пальто, Зима", "От 12000 RUB", "100 EUR", "Показан", "Под заказ", "Доступен"]) {
    assert.ok(html.includes(text), `missing ${text}`);
  }
  assert.match(html, /href="\/product\/42"/);
  assert.match(html, /href="https:\/\/shop\.example\/item"/);
  assert.match(html, /products-sentinel/);
  // Permissions load asynchronously; server render must not expose edit buttons.
  assert.doesNotMatch(html, /products-table-status-btn/);
});

test("NEW takes precedence over AGAIN and unsafe source links are not rendered", () => {
  const html = render({ tableProducts: [{ ...product, is_new: true, is_again: true, url: "javascript:alert(1)" }] });
  assert.match(html, />NEW<\/button>/);
  assert.doesNotMatch(html, />AGAIN<\/button>/);
  assert.doesNotMatch(html, /href="javascript:/);
  assert.match(html, /ссылка недоступна/);
  assert.match(render({ tableProducts: [{ ...product, is_again: true }] }), />AGAIN<\/button>/);
});

test("loading, loading-more and empty states are distinct", () => {
  const loading = render({ tableLoading: true, tableProducts: [] });
  assert.equal((loading.match(/aria-label="Загрузка товара"/g) || []).length, 8);
  assert.equal((loading.match(/admin-products-grid__skeleton-photo/g) || []).length, 8);
  assert.match(loading, /admin-products-grid__skeleton-status/);
  assert.doesNotMatch(loading, /По текущим фильтрам товаров нет/);
  const more = render({ tableLoadingMore: true });
  assert.equal((more.match(/aria-label="Загрузка товара"/g) || []).length, 4);
  assert.match(more, /Шерстяное пальто/);
  assert.match(render({ tableProducts: [] }), /По текущим фильтрам товаров нет/);
});

test("missing price and unavailable reason are explained on the card", () => {
  const html = render({ tableProducts: [{ ...product, price_summary: null, pricing_reason: "missing_weight", orderability_status: "unavailable", status_reason: "missing_images" }] });
  assert.match(html, /Не хватает веса для расчета/);
  assert.match(html, /У товара нет ни одной фотографии/);
  assert.match(html, /Недоступен/);
});

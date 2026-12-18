import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { createRequire } from "node:module";

const bundle = await build({
  stdin: {
    contents: `import { readAdminProductsTableCache, saveAdminProductsTableCache, patchAdminProductsTableCacheProduct } from './src/admin/admin-products-table-cache'; export { readAdminProductsTableCache, saveAdminProductsTableCache, patchAdminProductsTableCacheProduct };`,
    resolveDir: process.cwd(),
    loader: "js",
  },
  bundle: true,
  platform: "node",
  format: "cjs",
  write: false,
});
const module = { exports: {} };
new Function("require", "module", "exports", bundle.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const { readAdminProductsTableCache, saveAdminProductsTableCache, patchAdminProductsTableCacheProduct } = module.exports;

function entry(items) {
  return { items, total: items.length, overallTotal: items.length, offset: items.length, hasMore: false };
}

test("patches product status in every cached product list without touching other rows", () => {
  saveAdminProductsTableCache("/control/products?new_only=1", entry([
    { id: 7, visibility_status: "visible", availability_mode: "in_stock", orderability_status: "orderable", is_new: true, is_again: false },
    { id: 8, visibility_status: "visible", availability_mode: "in_stock", orderability_status: "orderable", is_new: false, is_again: true },
  ]));
  saveAdminProductsTableCache("/control/products", entry([
    { id: 7, visibility_status: "visible", availability_mode: "by_order", orderability_status: "orderable", is_new: false, is_again: false },
  ]));

  patchAdminProductsTableCacheProduct({
    id: 7,
    visibility_status: "hidden",
    availability_mode: "by_order",
    orderability_status: "unavailable",
    status_reason: "missing_images",
    lifecycle_status: "active",
  });

  const newOnly = readAdminProductsTableCache("/control/products?new_only=1");
  assert.equal(newOnly.items[0].visibility_status, "hidden");
  assert.equal(newOnly.items[0].availability_mode, "by_order");
  assert.equal(newOnly.items[0].orderability_status, "unavailable");
  assert.equal(newOnly.items[0].status_reason, "missing_images");
  assert.equal(newOnly.items[0].is_new, true);
  assert.equal(newOnly.items[0].is_again, false);
  assert.equal(newOnly.items[1].visibility_status, "visible");
  assert.equal(newOnly.items[1].is_again, true);

  const all = readAdminProductsTableCache("/control/products");
  assert.equal(all.items[0].visibility_status, "hidden");
  assert.equal(all.items[0].orderability_status, "unavailable");
});

test("ignores invalid product ids", () => {
  saveAdminProductsTableCache("/control/products", entry([
    { id: 7, visibility_status: "visible", availability_mode: "in_stock", orderability_status: "orderable", is_new: false, is_again: false },
  ]));
  patchAdminProductsTableCacheProduct({ id: 0, visibility_status: "hidden" });
  assert.equal(readAdminProductsTableCache("/control/products").items[0].visibility_status, "visible");
});

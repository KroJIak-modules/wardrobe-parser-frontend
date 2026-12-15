import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";

globalThis.window = { location: { origin: "http://localhost:10531" } };
const bundle = await build({
  entryPoints: ["src/shared/product-image.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const image = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`);

test("Shopify srcset preserves the original query and provides high-density sizes", () => {
  const source = "https://cdn.shopify.com/s/files/1/photo.jpg?v=123";
  const entries = image.getShopifyImageSrcSet(source).split(", ");
  assert.deepEqual(entries.map((entry) => entry.split(" ")[1]), ["480w", "640w", "960w", "1280w"]);
  for (const entry of entries) {
    const [url, descriptor] = entry.split(" ");
    const parsed = new URL(url);
    assert.equal(parsed.searchParams.get("v"), "123");
    assert.equal(parsed.searchParams.get("width"), descriptor.slice(0, -1));
  }
});

test("unknown, signed, local and lookalike hosts never receive a srcset", () => {
  for (const source of [
    "https://img07.shop-pro.jp/photo.jpg?signature=abc",
    "https://cdn.shopify.com.example.org/photo.jpg",
    "/api/v1/products/images/1",
    "data:image/png;base64,abc",
    null,
  ]) {
    assert.equal(image.getShopifyImageSrcSet(source), undefined);
  }
});

test("shopify product source gives variants by width and keeps the original query", () => {
  const source = image.buildProductImageSource("https://cdn.shopify.com/s/files/1/photo.jpg?v=123", {
    widths: [240, 480, 720],
    sizes: "240px",
    fallbackWidth: 480,
    quality: 82,
  });
  assert.equal(source.sizes, "240px");
  assert.equal(new URL(source.src).searchParams.get("width"), "480");
  assert.equal(new URL(source.src).searchParams.get("v"), "123");
  const entries = source.srcSet.split(", ");
  assert.deepEqual(entries.map((entry) => entry.split(" ")[1]), ["240w", "480w", "720w"]);
  for (const entry of entries) {
    const [url, descriptor] = entry.split(" ");
    const parsed = new URL(url);
    assert.equal(parsed.searchParams.get("width"), descriptor.slice(0, -1));
    assert.equal(parsed.searchParams.get("v"), "123");
  }
});

test("own product photos ask the backend for a resized copy", () => {
  const source = image.buildProductImageSource("/api/v1/products/images/12", {
    widths: [160, 320],
    sizes: "160px",
    fallbackWidth: 320,
    quality: 82,
  });
  assert.equal(source.sizes, "160px");
  assert.equal(new URL(source.src, "http://localhost").searchParams.get("w"), "320");
  assert.equal(new URL(source.src, "http://localhost").searchParams.get("q"), "82");
  const entries = source.srcSet.split(", ");
  assert.deepEqual(entries.map((entry) => entry.split(" ")[1]), ["160w", "320w"]);
  assert.equal(new URL(entries[1].split(" ")[0], "http://localhost").searchParams.get("w"), "320");
});

test("own product photos never ask for a width the backend rejects", () => {
  const source = image.buildProductImageSource("/api/v1/products/images/12", {
    widths: [10, 20],
    sizes: "10px",
    fallbackWidth: 10,
  });
  assert.equal(new URL(source.src, "http://localhost").searchParams.get("w"), "64");
  for (const entry of source.srcSet.split(", ")) {
    assert.equal(new URL(entry.split(" ")[0], "http://localhost").searchParams.get("w"), "64");
  }
});

test("foreign and signed photos stay untouched", () => {
  const source = image.buildProductImageSource("https://img07.shop-pro.jp/photo.jpg?signature=abc", {
    widths: [240, 480],
    sizes: "240px",
    fallbackWidth: 480,
  });
  assert.equal(source.srcSet, null);
  assert.equal(source.src, "https://img07.shop-pro.jp/photo.jpg?signature=abc");
});

test("width variants cover the display size for high-density screens", () => {
  assert.deepEqual(image.productImageWidths(240), [240, 480, 720]);
  assert.deepEqual(image.productImageWidths(1), [1, 2, 3]);
  // Слишком широкие варианты обрезаем, но 2x-вариант для Retina остаётся.
  assert.deepEqual(image.productImageWidths(900), [900, 1600]);
  assert.deepEqual(image.productImageWidths(1600), [1600]);
});

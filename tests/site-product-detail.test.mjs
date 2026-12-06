import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";

const bundle = await build({
  entryPoints: ["src/site/runtime/site-product-detail.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const detail = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`);

const product = {
  id: "41",
  path: "41-coat",
  name: "Coat",
  brand: "Brand",
  imageSrc: "default.jpg",
  imageAlt: "",
  availability: "Под заказ",
  availabilityCode: "preorder",
  sourceUrl: "https://example.com/",
  sourceVariants: [
    {
      size: "M",
      sources: [
        { id: "one", variantId: 101, priceRub: 100, imageUrls: ["one.jpg"], url: "https://example.com/one" },
        { id: "two", variantId: 102, priceRub: 200, imageUrls: ["two.jpg"], url: "https://example.com/two" },
      ],
    },
  ],
};

test("selected source controls variant, price and cart photo for the same size", () => {
  const source = detail.resolveSiteProductDetailSource(product, "M", "two");
  assert.equal(source.variantId, 102);
  assert.equal(source.priceRub, 200);
  assert.deepEqual(source.imageUrls, ["two.jpg"]);
  const cart = detail.buildSiteCartItemFromProduct(product, "M", "two");
  assert.equal(cart.variantId, 102);
  assert.equal(cart.snapshot.priceRub, 200);
  assert.equal(cart.snapshot.imageSrc, "two.jpg");
});

test("missing price cannot become a zero-priced cart item", () => {
  const missingPrice = {
    ...product,
    sourceVariants: [{ size: "M", sources: [{ ...product.sourceVariants[0].sources[0], priceRub: null }] }],
  };
  assert.throws(() => detail.buildSiteCartItemFromProduct(missingPrice, "M"), /без цены/);
});

test("merged product with sizes from different stores has several sources", () => {
  // У объединённого товара размеры приходят от разных магазинов, поэтому
  // одного размера с несколькими источниками нет — источник выбрать надо.
  const merged = {
    ...product,
    sourceVariants: [
      { size: "M", sources: [{ id: "11-201", variantId: 201, priceRub: 100, imageUrls: ["a.jpg"], url: "https://a.example/1" }] },
      { size: "L", sources: [{ id: "22-202", variantId: 202, priceRub: 200, imageUrls: ["b.jpg"], url: "https://b.example/2" }] },
    ],
  };
  assert.equal(detail.countSiteProductDetailSources(merged), 2);
  assert.equal(detail.hasSiteProductDetailMultipleSources(merged), true);
});

test("product of a single store is not treated as a multi-source product", () => {
  const single = {
    ...product,
    sourceVariants: [
      { size: "M", sources: [{ id: "11-201", variantId: 201, priceRub: 100, imageUrls: ["a.jpg"], url: "https://a.example/1" }] },
      { size: "L", sources: [{ id: "11-202", variantId: 202, priceRub: 200, imageUrls: ["b.jpg"], url: "https://a.example/2" }] },
    ],
  };
  assert.equal(detail.countSiteProductDetailSources(single), 1);
  assert.equal(detail.hasSiteProductDetailMultipleSources(single), false);
});

test("sources of one store are grouped into a single card with all its sizes", () => {
  // Один магазин, два товара: в окне источников это одна карточка со
  // списком размеров, а не две.
  const merged = {
    ...product,
    sourceVariants: [
      { size: "38", sources: [{ id: "11-201", variantId: 201, priceRub: 100, imageUrls: ["a.jpg"], url: "https://a.example/1" }] },
      { size: "40", sources: [{ id: "11-202", variantId: 202, priceRub: 200, imageUrls: ["b.jpg"], url: "https://a.example/1" }] },
      { size: "IT52", sources: [{ id: "22-203", variantId: 203, priceRub: 300, imageUrls: ["c.jpg"], url: "https://b.example/2" }] },
    ],
  };
  const groups = detail.groupSiteProductDetailSources(merged);
  assert.equal(groups.length, 2);
  assert.deepEqual(groups[0].variants.map((item) => item.size), ["38", "40"]);
  assert.deepEqual(groups[1].variants.map((item) => item.size), ["IT52"]);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";

const bundle = await build({
  entryPoints: ["src/admin/admin-filters-categories-state.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const state = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`);

test("hidden product ids are normalized and sorted", () => {
  assert.deepEqual(state.normalizeHiddenProductIds(["10", 2, 10, -1, null, "bad", 3.9]), [2, 3, 10]);
  assert.deepEqual(state.normalizeHiddenProductIds(null), []);
});

test("newly created filter and catalog ids are remapped after save", () => {
  const previousFilters = [
    {
      id: 1,
      children: [
        { id: 2, children: [] },
        { id: 99, children: [] },
      ],
    },
  ];
  const nextFilters = [
    {
      id: 1,
      children: [
        { id: 2, children: [] },
        { id: 105, children: [] },
      ],
    },
  ];
  assert.equal(state.remapFilterIdByTreePosition(previousFilters, nextFilters, 1), 1);
  assert.equal(state.remapFilterIdByTreePosition(previousFilters, nextFilters, 99), 105);
  assert.equal(state.remapFilterIdByTreePosition(previousFilters, nextFilters, 12345), null);

  const previousCatalogs = [{ id: 7 }, { id: 8 }];
  const nextCatalogs = [{ id: 7 }, { id: 12 }];
  assert.equal(state.remapCustomCatalogIdByPosition(previousCatalogs, nextCatalogs, 7), 7);
  assert.equal(state.remapCustomCatalogIdByPosition(previousCatalogs, nextCatalogs, 8), 12);
});

test("save signature normalizes categories and hidden product order", () => {
  const categoryBase = {
    id: 1,
    slug: "women",
    label: "Женское",
    behavior: "gender",
    system_filter_value: "women",
    children: [],
  };
  const categories = [
    {
      ...categoryBase,
      attachments: [
        { id: "a", kind: "filter", ref_id: 1, hidden_node_ids: [] },
        { id: "b", kind: "custom_catalog", ref_id: 2, hidden_node_ids: [] },
      ],
    },
  ];
  const first = state.buildTaxonomyEditorSaveSignature({
    filters: [],
    categories,
    custom_catalogs: [],
    hidden_product_ids: [5, 2],
  });
  const second = state.buildTaxonomyEditorSaveSignature({
    filters: [],
    categories: [
      {
        ...categoryBase,
        attachments: [{ id: "a", kind: "filter", ref_id: 1, hidden_node_ids: [] }],
      },
    ],
    custom_catalogs: [],
    hidden_product_ids: [2, 5],
  });
  assert.equal(first, second);
});


test("save signature ignores loaded manual product cards and tracks ids", () => {
  const filterBase = {
    id: 1,
    slug: "outerwear",
    label: "Верхняя одежда",
    display_label: "",
    mobile_pair_root_id: null,
    node_kind: "filter",
    is_enabled: true,
    restrict_by_gender: true,
    product_count: 0,
    children: [],
  };
  const product = {
    product_id: 7,
    source_name: "Source",
    url: "https://example.com/product/7",
    designer_name: "Designer",
    title: "Item",
    image_url: null,
    visibility_status: "visible",
    orderability_status: "orderable",
    assigned_filter_titles: [],
  };
  const first = state.buildTaxonomyEditorSaveSignature({
    filters: [
      {
        ...filterBase,
        rules: {
          local_category_keywords: [],
          title_keywords: [],
          manual_product_ids: [7],
          manual_products: [product],
        },
      },
    ],
    categories: [],
    custom_catalogs: [],
    hidden_product_ids: [],
  });
  const second = state.buildTaxonomyEditorSaveSignature({
    filters: [
      {
        ...filterBase,
        rules: {
          local_category_keywords: [],
          title_keywords: [],
          manual_product_ids: [7],
          manual_products: [{ ...product, title: "Another loaded card", assigned_filter_titles: ["X"] }],
        },
      },
    ],
    categories: [],
    custom_catalogs: [],
    hidden_product_ids: [],
  });
  assert.equal(first, second);

  const third = state.buildTaxonomyEditorSaveSignature({
    filters: [
      {
        ...filterBase,
        rules: {
          local_category_keywords: [],
          title_keywords: [],
          manual_product_ids: [7, 8],
          manual_products: [product],
        },
      },
    ],
    categories: [],
    custom_catalogs: [],
    hidden_product_ids: [],
  });
  assert.notEqual(first, third);
});

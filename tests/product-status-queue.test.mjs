import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { createRequire } from "node:module";

const bundle = await build({
  stdin: {
    contents: `import { ProductStatusQueue } from './src/admin/product-status-queue'; export { ProductStatusQueue };`,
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
const { ProductStatusQueue } = module.exports;

const product = {
  id: 7,
  visibility_status: "visible",
  availability_mode: "in_stock",
  orderability_status: "orderable",
};

test("serializes rapid toggles and applies the second click to confirmed server state", async () => {
  const writes = [];
  const resolvers = [];
  const rendered = [];
  const queue = new ProductStatusQueue({
    write: (id, state) => {
      writes.push({ id, state });
      return new Promise((resolve) => resolvers.push(() => resolve({ ...product, ...state })));
    },
    render: (item) => rendered.push(item),
    error: () => assert.fail("unexpected error"),
  });

  const first = queue.enqueue(product, "visibility");
  const second = queue.enqueue(product, "visibility");
  await Promise.resolve();
  assert.deepEqual(writes[0].state, { visibility_status: "hidden", availability_mode: "in_stock", orderability_status: "orderable" });
  resolvers.shift()();
  await Promise.resolve();
  assert.deepEqual(writes[1].state, { visibility_status: "visible", availability_mode: "in_stock", orderability_status: "orderable" });
  resolvers.shift()();
  assert.equal(await first, true);
  assert.equal(await second, true);
  assert.equal(rendered.at(-1).visibility_status, "visible");
});

test("replays pending click after a failed request and reports the error", async () => {
  const writes = [];
  const resolvers = [];
  const errors = [];
  const queue = new ProductStatusQueue({
    write: (id, state) => {
      writes.push({ id, state });
      return new Promise((resolve, reject) => resolvers.push({ resolve, reject }));
    },
    render: () => {},
    error: (error) => errors.push(error),
  });
  const first = queue.enqueue(product, "availability");
  const second = queue.enqueue(product, "visibility");
  await Promise.resolve();
  resolvers.shift().reject(new Error("conflict"));
  await Promise.resolve();
  assert.deepEqual(writes[1].state, { visibility_status: "hidden", availability_mode: "in_stock", orderability_status: "orderable" });
  resolvers.shift().resolve({ ...product, visibility_status: "hidden" });
  assert.equal(await first, false);
  assert.equal(await second, true);
  assert.equal(errors.length, 1);
});

test("overlays a stale reload after the mutation has completed", async () => {
  const queue = new ProductStatusQueue({
    write: async (_id, state) => ({ ...product, ...state }),
    render: () => {},
    error: () => assert.fail("unexpected error"),
  });
  const snapshot = queue.snapshot();
  await queue.enqueue(product, "visibility");
  assert.equal(queue.overlay(product, snapshot).visibility_status, "hidden");
  assert.equal(queue.overlay(product, queue.snapshot()).visibility_status, "visible");
});

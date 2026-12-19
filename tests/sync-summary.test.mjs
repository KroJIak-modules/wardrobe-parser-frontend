import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { createRequire } from "node:module";

const bundle = await build({
  stdin: {
    contents: `
      import React from 'react';
      import { renderToStaticMarkup } from 'react-dom/server';
      import { SyncSummary, formatSyncErrorText } from './src/admin/sync-summary';
      export function renderSummary(latestJob) {
        return renderToStaticMarkup(React.createElement(SyncSummary, {
          latestJob,
          isSyncInProgress: false,
          formatDateTime: () => '19.12.2026, 12:00',
          formatSyncStatusRu: () => 'Завершено с ошибкой',
        }));
      }
      export { formatSyncErrorText };
    `,
    resolveDir: process.cwd(),
    loader: "jsx",
  },
  bundle: true,
  platform: "node",
  format: "cjs",
  define: { "process.env.NODE_ENV": '"production"' },
  loader: { ".css": "empty" },
  write: false,
});
const module = { exports: {} };
new Function("require", "module", "exports", bundle.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const { renderSummary, formatSyncErrorText } = module.exports;

const baseJob = {
  job_id: "1",
  status: "failed",
  created_at: "2026-12-19T09:00:00Z",
  started_at: "2026-12-19T09:00:01Z",
  finished_at: "2026-12-19T09:01:00Z",
  total_sources: 1,
  processed_sources: 1,
  progress_percent: 100,
  products_seen: 0,
  products_applied: 0,
  failed_products: 0,
  warning_products: 0,
  source_issues: [],
  current_source_name: null,
  current_stage: null,
  can_cancel: false,
  error: "Синхронизация прервалась из-за перезапуска сервера.",
};

test("sync error is rendered as a visual block without a trailing period", () => {
  const html = renderSummary(baseJob);
  assert.match(html, /<div class="sync-summary__job-error" role="alert">Синхронизация прервалась из-за перезапуска сервера<\/div>/);
  assert.doesNotMatch(html, /перезапуска сервера\./);
});

test("sync error formatter strips trailing periods from source issue titles too", () => {
  assert.equal(formatSyncErrorText("Синхронизация прервалась из-за перезапуска сервера."), "Синхронизация прервалась из-за перезапуска сервера");
  assert.equal(formatSyncErrorText("Без точки"), "Без точки");
  const html = renderSummary({
    ...baseJob,
    source_issues: [{
      source_id: "5",
      source_name: "Miss Sixty",
      kind: "source_unavailable",
      title: "Сайт источника временно недоступен.",
      affected_products: 0,
      reasons: [],
    }],
  });
  assert.match(html, /<p>Сайт источника временно недоступен<\/p>/);
  assert.doesNotMatch(html, /недоступен\./);
});

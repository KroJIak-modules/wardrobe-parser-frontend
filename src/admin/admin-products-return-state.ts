type AdminProductsReturnState = {
  href: string;
  scrollY: number;
  loadedCount: number;
  /** Товар, который был у верхнего края экрана, и его отступ от него. */
  anchorId: number | null;
  anchorOffset: number;
  pending: boolean;
  capturedAt: number;
};

export type AdminProductsListAnchor = {
  id: number;
  offset: number;
};

export type AdminProductsRestoreTarget = {
  scrollY: number;
  loadedCount: number;
  anchor: AdminProductsListAnchor | null;
};

const STORAGE_KEY = "admin-products-return-state:v1";
// Сохранённая позиция актуальна, пока пользователь возвращается к списку.
// Если он не вернулся за это время, восстанавливать уже нечего.
const RETURN_STATE_TTL_MS = 5 * 60 * 1000;

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.sessionStorage !== "undefined";
}

/**
 * Опорный товар списка: верхний видимый элемент и его отступ от края экрана.
 * Восстановление по нему точнее, чем по пикселям: строки после загрузки
 * могут занять другую высоту, но товар останется на том же месте экрана.
 */
export function captureAdminProductsListAnchor(): AdminProductsListAnchor | null {
  if (!isBrowser()) {
    return null;
  }
  let best: AdminProductsListAnchor | null = null;
  for (const node of document.querySelectorAll<HTMLElement>("[data-product-id]")) {
    const rect = node.getBoundingClientRect();
    if (rect.bottom <= 0 || rect.top >= window.innerHeight) {
      continue;
    }
    const id = Number(node.dataset.productId);
    if (!Number.isFinite(id)) {
      continue;
    }
    if (!best || rect.top < best.offset) {
      best = { id, offset: rect.top };
    }
  }
  return best;
}

/** Позиция прокрутки, при которой опорный товар окажется на своём месте. */
export function resolveAdminProductsRestoreScrollTop(anchor: AdminProductsListAnchor | null, fallbackScrollY: number): number {
  if (!anchor) {
    return fallbackScrollY;
  }
  const node = document.querySelector<HTMLElement>(`[data-product-id="${anchor.id}"]`);
  if (!node) {
    return fallbackScrollY;
  }
  return window.scrollY + (node.getBoundingClientRect().top - anchor.offset);
}

function normalizeState(payload: unknown): AdminProductsReturnState | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }
  const raw = payload as Record<string, unknown>;
  const href = String(raw.href || "").trim();
  const scrollY = Number(raw.scrollY);
  const loadedCount = Number(raw.loadedCount);
  if (!href || !Number.isFinite(scrollY) || scrollY < 0 || !Number.isFinite(loadedCount) || loadedCount < 0) {
    return null;
  }
  const anchorId = Number(raw.anchorId);
  return {
    href,
    scrollY,
    loadedCount,
    anchorId: Number.isFinite(anchorId) && anchorId > 0 ? anchorId : null,
    anchorOffset: Number.isFinite(Number(raw.anchorOffset)) ? Number(raw.anchorOffset) : 0,
    pending: raw.pending !== false,
    capturedAt: Number(raw.capturedAt) || 0,
  };
}

export function readAdminProductsReturnState(): AdminProductsReturnState | null {
  if (!isBrowser()) {
    return null;
  }
  try {
    return normalizeState(JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) || "null"));
  } catch {
    return null;
  }
}

export function captureAdminProductsReturnState(input: {
  href: string;
  scrollY: number;
  loadedCount: number;
  anchor?: AdminProductsListAnchor | null;
}): void {
  if (!isBrowser()) {
    return;
  }
  const href = String(input.href || "").trim();
  if (!href) {
    return;
  }
  const anchor = input.anchor ?? null;
  const payload: AdminProductsReturnState = {
    href,
    scrollY: Math.max(0, Math.round(input.scrollY)),
    loadedCount: Math.max(0, Math.round(input.loadedCount)),
    anchorId: anchor?.id ?? null,
    anchorOffset: anchor?.offset ?? 0,
    pending: true,
    capturedAt: Date.now(),
  };
  window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

export function markAdminProductsReturnStateRestored(): void {
  if (!isBrowser()) {
    return;
  }
  const current = readAdminProductsReturnState();
  if (!current) {
    return;
  }
  window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ ...current, pending: false }));
}

/** Сохранённая позиция ещё актуальна: пользователь недавно уходил в карточку. */
export function isAdminProductsReturnStateFresh(state: AdminProductsReturnState, now = Date.now()): boolean {
  if (!state.capturedAt) {
    return false;
  }
  return now - state.capturedAt <= RETURN_STATE_TTL_MS;
}

export function getAdminProductsReturnHref(): string | null {
  return readAdminProductsReturnState()?.href || null;
}

/**
 * Цель восстановления позиции: куда вернуть страницу и какая строка должна
 * оказаться на своём месте.
 *
 * Читается синхронно, до первой отрисовки: если ждать эффекта, браузер
 * успеет показать верх страницы, а потом список прыгнет вниз.
 */
export function readAdminProductsRestoreTarget(href: string): AdminProductsRestoreTarget | null {
  const state = readAdminProductsReturnState();
  if (!state?.pending || state.href !== href) {
    return null;
  }
  if (!isAdminProductsReturnStateFresh(state)) {
    return null;
  }
  return {
    scrollY: state.scrollY,
    loadedCount: state.loadedCount,
    anchor: state.anchorId ? { id: state.anchorId, offset: state.anchorOffset } : null,
  };
}

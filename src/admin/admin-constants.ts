import type { AdminTab, CurrencyCode, FinalRoundingMode, PricingFieldKey } from "./admin-types";
import type { AdminMePayload } from "../shared/admin-auth";
import { hasAnyAdminPermission } from "../shared/admin-permissions";
import { ADMIN_PERMISSION_SCOPES, type AdminScopeKey } from "../shared/admin-permission-scopes";

const tabs: { key: AdminTab; label: string }[] = [
  { key: "products", label: "Все товары" },
  { key: "dedup", label: "Дедубликация" },
  { key: "showcase-structure", label: "Структура витрины" },
  { key: "designers", label: "Дизайнеры" },
  { key: "sources", label: "Источники" },
  { key: "pricing", label: "Ценообразование" },
  { key: "payments", label: "Платежи" },
  { key: "weight", label: "Вес" },
  { key: "content", label: "Контент" },
  { key: "security", label: "Безопасность" },
];

// Какой раздел прав открывает вкладку панели управления.
const ADMIN_TAB_SCOPE_KEYS: Record<AdminTab, AdminScopeKey | null> = {
  products: "control.showcase",
  dedup: "control.dedup",
  "showcase-structure": "control.categories",
  designers: "control.designers",
  sources: "control.sources",
  pricing: "control.pricing",
  payments: "control.payments",
  weight: "control.weight",
  content: "control.content",
  // «Безопасность» открывается суперпользователю либо тем, у кого есть
  // права на пароль сайта или перенос настроек.
  security: null,
};

const ADMIN_SCOPE_READ_KEYS: Record<AdminScopeKey, string> = Object.fromEntries(
  ADMIN_PERMISSION_SCOPES.map((scope) => [scope.key, scope.read]),
) as Record<AdminScopeKey, string>;

/** Открыта ли вкладка панели управления для этого администратора. */
const canOpenAdminTab = (admin: AdminMePayload | null | undefined, tab: AdminTab): boolean => {
  if (!admin) {
    return false;
  }
  if (tab === "security") {
    return Boolean(admin.is_superuser)
      || hasAnyAdminPermission(admin, "control.site_access.read")
      || hasAnyAdminPermission(admin, "control.settings_transfer.read");
  }
  if (tab === "sources") {
    // Вкладка «Источники» нужна и тем, у кого есть только права
    // синхронизации: там живёт блок «Автоматическая синхронизация».
    return hasAnyAdminPermission(admin, "control.sources.read")
      || hasAnyAdminPermission(admin, "control.sync.read");
  }
  const scopeKey = ADMIN_TAB_SCOPE_KEYS[tab];
  if (!scopeKey) {
    return false;
  }
  const scope = ADMIN_SCOPE_READ_KEYS[scopeKey];
  return hasAnyAdminPermission(admin, scope);
};

/** Первая вкладка панели управления, доступная администратору. */
const firstAccessibleAdminTab = (admin: AdminMePayload | null | undefined): AdminTab | null => {
  if (!admin) {
    return null;
  }
  const found = tabs.find((item) => canOpenAdminTab(admin, item.key));
  return found ? found.key : null;
};

const tabKeys = new Set<AdminTab>(tabs.map((item) => item.key));
const DEFAULT_ADMIN_TAB: AdminTab = tabs[0]?.key ?? "products";

const currencyOptions = ["RUB", "EUR", "USD", "GBP"];
const PAGE_SIZE = 100;

const pricingNumericKeys: PricingFieldKey[] = [
  "weight_tolerance",
  "customs_duty_rate",
  "customs_processing_rate",
  "customs_fixed_rub",
  "payment_fee_rate",
  "tax_rate",
  "eur_to_usd_rate",
  "gbp_to_usd_rate",
  "jpy_to_usd_rate",
  "usdt_to_rub_rate",
  "usdt_extra_rub",
];

const finalRoundingOptions: Array<{ value: FinalRoundingMode; label: string }> = [
  { value: "none", label: "Не округлять" },
  { value: "unit", label: "До единицы" },
  { value: "ten", label: "До десяток" },
  { value: "hundred", label: "До сотен" },
  { value: "thousand", label: "До тысячи" },
];

const legendKeyToLatex: Record<string, string> = {
  SP: "SP",
  SPU: "SPU",
  SPE: "SPE",
  SPR: "SPR",
  BBR: "BBR",
  BEX: "BEX",
  BFX: "BFX",
  E2U: "E2U",
  G2U: "G2U",
  J2U: "J2U",
  PRM: "PRM",
  BSC: "BSC",
  BUY: "BUY",
  PFR: "PFR",
  PFRP: "PFRP",
  THR: "THR",
  DUT: "DUT",
  CPR: "CPR",
  CFX: "CFX",
  CDR: "CDR",
  SSR: "SSR",
  SUP: "SUP",
  RNG: "RNG",
  SUB: "SUB",
  SVC: "SVC",
  SUBM: "SUBM",
  TXR: "TXR",
  TAX: "TAX",
  MP: "MP",
  MUP: "MUP",
  RND: "RND",
  FPR: "FPR",
  SP_USD: "SPU",
  SP_EUR: "SPE",
  SP_RUB: "SPR",
  THR_EUR: "THR",
  DUTY: "DUT",
  CUSTOMS_PROC: "CPR",
  CUSTOMS_FIXED: "CFX",
  CUSTOMS_RUB: "CDR",
  BYBIT_USDT_RUB: "BBR",
  BYBIT_EXTRA: "BEX",
  FX_USDT_RUB: "BFX",
  EUR2USD: "E2U",
  GBP2USD: "G2U",
  JPY2USD: "J2U",
  PROMO: "PRM",
  BSC_RUB: "BSC",
  BUYOUT_RUB: "BUY",
  PAYMENT_FEE_RUB: "PFR",
  PAYMENT_FEE_RATE: "PFRP",
  STC_RUB: "SSR",
  "SSR[SUPPLIER][STEP]": "SSR[SUP,RNG]",
  SUPPLIER: "SUP",
  STEP: "RNG",
  TAX_RATE: "TXR",
  TAX_RUB: "TAX",
  FP_RUB: "FPR",
};

const pricingFieldMeta: Array<{ key: PricingFieldKey; symbolLatex: string; label: string; hint: string; step?: string }> = [
  { key: "weight_tolerance", symbolLatex: "WT", label: "Запас по весу", hint: "Коэффициент к весу: 1 = без запаса, 1.1 = +10%.", step: "0.01" },
  { key: "customs_duty_rate", symbolLatex: "DUT", label: "Ставка пошлины", hint: "Процент пошлины на сумму выше порога. Пример: 0.15 = 15%.", step: "0.001" },
  { key: "customs_processing_rate", symbolLatex: "CPR", label: "Обработка пошлины", hint: "Дополнительная комиссия на саму пошлину. Пример: 0.08 = 8%.", step: "0.001" },
  { key: "customs_fixed_rub", symbolLatex: "CFX", label: "Фикс таможни (RUB)", hint: "Фиксированная добавка к таможне в рублях, если пошлина срабатывает.", step: "0.01" },
  { key: "payment_fee_rate", symbolLatex: "PFRP", label: "Комиссия платёжки", hint: "Комиссия платежной системы с суммы выкупа товара. Пример: 0.02 = 2%.", step: "0.001" },
  { key: "tax_rate", symbolLatex: "TXR", label: "Налог", hint: "Налог на полную итоговую сумму. Пример: 0.06 = 6%.", step: "0.001" },
  { key: "eur_to_usd_rate", symbolLatex: "E2U", label: "EUR -> USD", hint: "Коэффициент перевода цены товара из EUR в USD.", step: "0.0001" },
  { key: "gbp_to_usd_rate", symbolLatex: "G2U", label: "GBP -> USD", hint: "Коэффициент перевода цены товара из GBP в USD.", step: "0.0001" },
  { key: "jpy_to_usd_rate", symbolLatex: "J2U", label: "JPY -> USD", hint: "Коэффициент перевода цены товара из JPY в USD.", step: "0.000001" },
  { key: "usdt_to_rub_rate", symbolLatex: "BBR", label: "USDT -> RUB", hint: "Базовый курс USDT/RUB, который приходит из Bybit.", step: "0.0001" },
  { key: "usdt_extra_rub", symbolLatex: "BEX", label: "Надбавка к USDT", hint: "Ручная надбавка к курсу USDT/RUB в рублях.", step: "0.01" },
];

const dedupReasonLabelMap: Record<string, string> = {
  same_title: "Одинаковое название",
  title_match: "Название",
  title_similar: "Похожее название",
  close_title: "Близкое название",
  same_designer: "Дизайнер",
  same_weight: "Одинаковый вес",
  price_close: "Цена",
  handle_match: "Совпадение ссылки",
  handle_similar: "Похожая ссылка",
  shared_tokens: "Общие слова",
  shared_description_words: "Общие слова в описании",
  shared_source_tags: "Общие теги источников",
  image_overlap: "Фото",
  variant_overlap: "Варианты",
  auto_match: "Автосопоставление",
};

const dedupActionLabelMap: Record<string, string> = {
  combine: "Соединены",
  keep_left: "Оставлен левый",
  keep_right: "Оставлен правый",
  merge: "Объединение",
  reject: "Не дубль",
};

const normalizeAdminTab = (raw: string | undefined): AdminTab => {
  if (!raw) {
    return DEFAULT_ADMIN_TAB;
  }
  return tabKeys.has(raw as AdminTab) ? (raw as AdminTab) : DEFAULT_ADMIN_TAB;
};

const normalizeCurrencyCode = (value: string | null | undefined, fallback: CurrencyCode = "RUB"): CurrencyCode => {
  const upper = (value || "").trim().toUpperCase();
  if (upper === "RUB" || upper === "USD" || upper === "EUR" || upper === "GBP" || upper === "JPY") {
    return upper;
  }
  return fallback;
};

export {
  ADMIN_TAB_SCOPE_KEYS,
  canOpenAdminTab,
  firstAccessibleAdminTab,
  currencyOptions,
  dedupActionLabelMap,
  dedupReasonLabelMap,
  DEFAULT_ADMIN_TAB,
  finalRoundingOptions,
  legendKeyToLatex,
  normalizeAdminTab,
  normalizeCurrencyCode,
  PAGE_SIZE,
  pricingFieldMeta,
  pricingNumericKeys,
  tabs,
};

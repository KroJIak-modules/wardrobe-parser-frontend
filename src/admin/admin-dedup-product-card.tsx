import type { KeyboardEvent, MouseEvent } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { ImageWithFallback } from "../shared/image-with-fallback";
import { getProductPrimaryImageUrl } from "../shared/product-image";
import type { ProductPriceSummary } from "../shared/live-data-types";
import { withPriceRangePrefix } from "../shared/product-pricing";
import "./admin-dedup-product-card.css";

type Props = {
  id: number;
  title: string;
  designerName: string | null;
  priceSummary?: ProductPriceSummary | null;
  imageCount: number;
  imageUrls: string[];
  imageIds: number[];
  url: string;
  sourceName?: string | null;
  categoryName?: string | null;
  onOpen: (event: MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>, productId: number) => void;
  disabled?: boolean;
  chooseAction?: { label: string; direction: "left" | "right"; onChoose: () => void; busy: boolean };
};

function formatSourcePriceLabel(value: number | null | undefined, currency: string, from: boolean): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "—";
  }
  const amount = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: Number.isInteger(Number(value)) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(Number(value));
  return withPriceRangePrefix(`${amount} ${currency}`.trim(), from);
}

export function AdminDedupProductCard({
  id,
  title,
  designerName,
  priceSummary = null,
  imageCount,
  imageUrls,
  imageIds,
  url,
  sourceName,
  categoryName,
  onOpen,
  disabled = false,
  chooseAction,
}: Props) {
  const hasExternalProductUrl = Boolean(url && !String(url).startsWith("manual://"));
  const cardClassName = `dedup-col dedup-card${disabled ? " dedup-card--disabled" : " dedup-card--clickable"}`;
  const normalizedCurrency = String(priceSummary?.source_currency || "").trim().toUpperCase() || "RUB";
  const priceLabel = formatSourcePriceLabel(
    priceSummary?.source_display_price ?? null,
    normalizedCurrency,
    Boolean(priceSummary?.source_has_range),
  );
  return (
    <article
      className={cardClassName}
      onClick={(event) => { if (!disabled) onOpen(event, id); }}
      onMouseDown={(event) => {
        if (!disabled && event.button === 1) {
          onOpen(event, id);
        }
      }}
      onKeyDown={(event) => {
        if (!disabled && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault();
          onOpen(event, id);
        }
      }}
      role={disabled ? undefined : "button"}
      tabIndex={disabled ? undefined : 0}
      aria-disabled={disabled || undefined}
    >
      <div className="dedup-card-image">
      <ImageWithFallback
        src={getProductPrimaryImageUrl({ image_urls: imageUrls, image_ids: imageIds }, { width: 390, height: 520, quality: 70 })}
        alt={title}
        className="dedup-card-media"
        placeholderClassName="dedup-card-media dedup-card-media--placeholder photo-placeholder"
        placeholderText={imageCount > 0 ? `${imageCount} фото` : "Нет фото"}
      />
      </div>
      {chooseAction && !disabled ? (
        <button type="button" className={`dedup-card-choose dedup-card-choose--${chooseAction.direction}`} aria-label={chooseAction.label} data-tooltip={chooseAction.label} disabled={chooseAction.busy} onClick={(event) => { event.stopPropagation(); chooseAction.onChoose(); }}>
          {chooseAction.direction === "left" ? <ArrowLeft size={22} /> : <ArrowRight size={22} />}
        </button>
      ) : null}
      <div className="dedup-card-body">
        <p className="dedup-card-designer">{designerName || "-"}</p>
        <strong className="dedup-card-title">{title}</strong>
        {categoryName ? <p className="muted dedup-card-meta">{categoryName}</p> : null}
        <div className="dedup-card-prices">
          <p className="dedup-card-price">{priceLabel}</p>
          <p className="dedup-card-price dedup-card-price--rub">
            {priceSummary?.final_display_price == null
              ? "—"
              : `${new Intl.NumberFormat("ru-RU").format(priceSummary.final_display_price)} ₽`}
          </p>
        </div>
        <div className="dedup-card-source">
          <span>Источник:</span>
          {sourceName && hasExternalProductUrl ? (
            <a href={url} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()}>{sourceName}</a>
          ) : <span className="dedup-card-source__name">{sourceName || "—"}</span>}
        </div>
      </div>
    </article>
  );
}

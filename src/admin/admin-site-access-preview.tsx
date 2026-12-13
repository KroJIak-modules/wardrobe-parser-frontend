import { useEffect, useMemo, useRef, useState } from "react";
import { SitePasswordCard } from "@site/pages/password/site-password-card";
import { buildSiteImageProbeUrl } from "@site/features/image/site-image-source";
import { useSiteImageTone } from "@site/runtime/use-site-image-tone";
import { API_BASE, authFetch } from "../shared/admin-auth";
import "@site/pages/password/site-password-page.css";
import "./admin-site-access-preview.css";

type PreviewVariant = "desktop" | "mobile";

type HeroAsset = {
  id: number;
  url: string;
  media_kind: "image" | "video";
};

type Props = {
  title: string;
  description: string;
};

const FRAME_WIDTH = 420;

/** Размеры экрана посетителя: столько пикселей он видит на реальном устройстве. */
const VIEWPORTS: Record<PreviewVariant, { width: number; height: number }> = {
  desktop: { width: 1280, height: 914 },
  mobile: { width: 390, height: 844 },
};

/** Размер рамки превью: на компьютере — окно, на телефоне — сам телефон. */
const FRAMES: Record<PreviewVariant, { width: number; height: number }> = {
  desktop: { width: 420, height: 300 },
  mobile: { width: 200, height: 420 },
};

function withWidth(url: string, width: number): string {
  const separator = url.includes("?") ? "&" : "?";
  return `${url}${separator}w=${width}`;
}

export function AdminSiteAccessPreview({ title, description }: Props) {
  const [variant, setVariant] = useState<PreviewVariant>("desktop");
  const [hero, setHero] = useState<HeroAsset | null>(null);
  const cardRef = useRef<HTMLFormElement | null>(null);
  const viewport = VIEWPORTS[variant];

  useEffect(() => {
    let disposed = false;
    const query = variant === "mobile" ? "mobile" : "desktop";
    void authFetch(`${API_BASE}/site/home/hero?viewport=${query}`)
      .then(async (response) => {
        if (!response.ok) {
          return null;
        }
        return (await response.json()) as { asset: HeroAsset | null };
      })
      .then((payload) => {
        if (!disposed) {
          setHero(payload?.asset ?? null);
        }
      })
      .catch(() => {
        if (!disposed) {
          setHero(null);
        }
      });
    return () => {
      disposed = true;
    };
  }, [variant]);

  // Фон-картинка: маленькая копия, чтобы превью не тянуло оригинал.
  const heroImageUrl = useMemo(() => {
    if (!hero || hero.media_kind !== "image") {
      return null;
    }
    return withWidth(hero.url, 960);
  }, [hero]);

  const toneAsset = useMemo(() => {
    if (!hero || hero.media_kind !== "image") {
      return null;
    }
    const probe = buildSiteImageProbeUrl(hero.url);
    return probe ? { url: probe } : null;
  }, [hero]);

  const { tone } = useSiteImageTone({
    asset: toneAsset,
    targetRef: cardRef,
    surfaceSelector: ".admin-site-access__preview-surface",
  });

  const frame = FRAMES[variant];
  const scale = Math.min(frame.width / viewport.width, frame.height / viewport.height);
  const renderedWidth = viewport.width * scale;
  const renderedHeight = viewport.height * scale;
  const offsetX = Math.max(0, (frame.width - renderedWidth) / 2);
  const offsetY = Math.max(0, (frame.height - renderedHeight) / 2);

  return (
    <div className="admin-site-access__preview">
      <div className="admin-site-access__preview-toolbar">
        <span>Как видит посетитель</span>
        <div className="admin-site-access__preview-switch" role="group" aria-label="Размер экрана">
          <button
            type="button"
            className={variant === "desktop" ? "tab tab--active" : "tab"}
            onClick={() => setVariant("desktop")}
          >
            Компьютер
          </button>
          <button
            type="button"
            className={variant === "mobile" ? "tab tab--active" : "tab"}
            onClick={() => setVariant("mobile")}
          >
            Телефон
          </button>
        </div>
      </div>

      <div
        className="admin-site-access__preview-frame"
        data-variant={variant}
        style={{ width: frame.width, height: frame.height }}
      >
        <div
          className="site-password admin-site-access__preview-surface"
          data-variant={variant}
          style={{
            width: viewport.width,
            height: viewport.height,
            transform: `scale(${scale})`,
            left: offsetX,
            top: offsetY,
          }}
        >
          {heroImageUrl ? (
            <div className="site-password__hero">
              <img className="site-password__hero-media" src={heroImageUrl} alt="" />
            </div>
          ) : null}
          <div className="site-password__scrim" />
          <SitePasswordCard
            cardRef={cardRef}
            title={title}
            description={description}
            password=""
            onPasswordChange={() => {}}
            tone={tone}
            readOnly
          />
        </div>
      </div>
    </div>
  );
}

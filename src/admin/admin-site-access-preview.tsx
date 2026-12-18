import { useEffect, useMemo, useRef, useState } from "react";
import { SitePasswordCard } from "@site/pages/password/site-password-card";
import { buildSiteImageProbeUrl } from "@site/features/image/site-image-source";
import { useSiteImageTone } from "@site/runtime/use-site-image-tone";
import { API_BASE, authFetch } from "../shared/admin-auth";
import { AdminImageWithSkeleton } from "./admin-content-image";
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
  /** Защита выключена: предпросмотр показывается серым. */
  dimmed?: boolean;
};

/** Размеры экрана посетителя: столько пикселей он видит на реальном устройстве. */
const VIEWPORTS: Record<PreviewVariant, { width: number; height: number }> = {
  desktop: { width: 1280, height: 914 },
  mobile: { width: 390, height: 844 },
};

/** Размер рамки превью: на компьютере — окно, на телефоне — сам телефон. */
export const SITE_ACCESS_PREVIEW_FRAMES: Record<PreviewVariant, { width: number; height: number }> = {
  desktop: { width: 420, height: 300 },
  mobile: { width: 186, height: 400 },
};

function withWidth(url: string, width: number): string {
  const separator = url.includes("?") ? "&" : "?";
  return `${url}${separator}w=${width}`;
}

function PreviewScreen({
  variant,
  title,
  description,
  hero,
}: {
  variant: PreviewVariant;
  title: string;
  description: string;
  hero: HeroAsset | null;
}) {
  const cardRef = useRef<HTMLFormElement | null>(null);
  const viewport = VIEWPORTS[variant];
  const frame = SITE_ACCESS_PREVIEW_FRAMES[variant];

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

  const scale = Math.min(frame.width / viewport.width, frame.height / viewport.height);
  const renderedWidth = viewport.width * scale;
  const renderedHeight = viewport.height * scale;
  const offsetX = Math.max(0, (frame.width - renderedWidth) / 2);
  const offsetY = Math.max(0, (frame.height - renderedHeight) / 2);

  return (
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
            <AdminImageWithSkeleton
              className="site-password__hero-media"
              src={heroImageUrl}
              alt=""
              loading="eager"
              skeletonClassName="admin-settings-skeleton-media admin-settings-skeleton-media--dark"
            />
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
  );
}

/**
 * Превью экрана пароля: как витрину видит посетитель на компьютере и на телефоне.
 *
 * Сайт не грузится — рисуется только карточка пароля, поэтому превью
 * появляется мгновенно и не мешает админке.
 */
export function AdminSiteAccessPreview({ title, description, dimmed = false }: Props) {
  const [heroes, setHeroes] = useState<Record<PreviewVariant, HeroAsset | null>>({
    desktop: null,
    mobile: null,
  });

  useEffect(() => {
    let disposed = false;
    const load = async (viewport: PreviewVariant) => {
      try {
        const response = await authFetch(`${API_BASE}/site/home/hero?viewport=${viewport}`);
        if (!response.ok) {
          return null;
        }
        return ((await response.json()) as { asset: HeroAsset | null }).asset ?? null;
      } catch {
        return null;
      }
    };
    void Promise.all([load("desktop"), load("mobile")]).then(([desktop, mobile]) => {
      if (!disposed) {
        setHeroes({ desktop, mobile });
      }
    });
    return () => {
      disposed = true;
    };
  }, []);

  return (
    <div className={dimmed ? "admin-site-access__preview admin-site-access__preview--off" : "admin-site-access__preview"}>
      <span className="admin-site-access__preview-label">Предпросмотр</span>
      <div className="admin-site-access__preview-frames">
        <PreviewScreen variant="desktop" title={title} description={description} hero={heroes.desktop} />
        <PreviewScreen variant="mobile" title={title} description={description} hero={heroes.mobile} />
      </div>
    </div>
  );
}

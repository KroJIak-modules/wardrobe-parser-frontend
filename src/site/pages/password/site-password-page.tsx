import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { storefrontHomeState } from "../../app/site-home-entry";
import { SiteImage } from "../../features/image/site-image";
import { buildSiteImageProbeUrl, buildSiteImageSource } from "../../features/image/site-image-source";
import {
  siteApiJson,
  type SiteApiAccessStatusResponse,
  type SiteApiMediaAsset,
} from "../../runtime/site-public-api";
import { useSiteMediaQuery } from "../../runtime/use-site-media-query";
import { SitePasswordCard } from "./site-password-card";
import { useSiteImageTone } from "../../runtime/use-site-image-tone";
import "./site-password-page.css";

type Props = {
  status: SiteApiAccessStatusResponse;
  onUnlock: (password: string) => Promise<void>;
};

type HeroState = {
  desktop: SiteApiMediaAsset | null;
  mobile: SiteApiMediaAsset | null;
};

const EMPTY_HERO: HeroState = {
  desktop: null,
  mobile: null,
};

export function SitePasswordPage({ status, onUnlock }: Props) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isMobileLayout = useSiteMediaQuery("(max-width: 640px)");
  const [hero, setHero] = useState<HeroState>(EMPTY_HERO);
  const [isHeroResolved, setIsHeroResolved] = useState(false);
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cardRef = useRef<HTMLFormElement | null>(null);

  useEffect(() => {
    let disposed = false;
    Promise.all([
      siteApiJson<{ viewport: "desktop" | "mobile"; asset: SiteApiMediaAsset | null }>("/site/home/hero?viewport=desktop"),
      siteApiJson<{ viewport: "desktop" | "mobile"; asset: SiteApiMediaAsset | null }>("/site/home/hero?viewport=mobile"),
    ])
      .then(([desktop, mobile]) => {
        if (!disposed) {
          setHero({ desktop: desktop.asset, mobile: mobile.asset });
          setIsHeroResolved(true);
        }
      })
      .catch(() => {
        if (!disposed) {
          setHero(EMPTY_HERO);
          setIsHeroResolved(true);
        }
      });
    return () => {
      disposed = true;
    };
  }, []);

  useEffect(() => {
    document.title = status.title || "Anton Shell";
  }, [status.title]);

  const heroAsset = isMobileLayout ? hero.mobile ?? hero.desktop : hero.desktop;
  const heroImage = useMemo(
    () => buildSiteImageSource(heroAsset?.url ?? null, "showcaseHero"),
    [heroAsset?.url],
  );
  const imageAsset = useMemo(
    () => (
      heroAsset?.media_kind === "image"
        ? { url: buildSiteImageProbeUrl(heroAsset.url) ?? heroAsset.url }
        : null
    ),
    [heroAsset],
  );
  const { tone, isResolved: isToneResolved } = useSiteImageTone({
    asset: imageAsset,
    targetRef: cardRef,
    surfaceSelector: ".site-password",
  });
  const isCardReady = isHeroResolved && (imageAsset === null || isToneResolved);
  const nextUrl = useMemo(() => searchParams.get("next") || "/", [searchParams]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await onUnlock(password);
      navigate(nextUrl, {
        replace: true,
        state: nextUrl === "/" ? storefrontHomeState() : undefined,
      });
    } catch (error) {
      setError(error instanceof Error ? error.message : "Неверный пароль");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="site-password">
      {heroAsset ? (
        heroAsset.media_kind === "video" ? (
          <video className="site-password__hero" src={heroAsset.url} autoPlay loop muted playsInline preload="metadata" />
        ) : (
          <SiteImage
            src={heroImage.src ?? heroAsset.url}
            srcSet={heroImage.srcSet ?? undefined}
            sizes={heroImage.sizes ?? undefined}
            alt=""
            className="site-password__hero-media"
            wrapperClassName="site-password__hero"
            fillContainer
            enableSkeleton={false}
          />
        )
      ) : (
        <div className="site-password__hero" aria-hidden="true" />
      )}
      <div className="site-password__scrim" aria-hidden="true" />
      <SitePasswordCard
        cardRef={cardRef}
        title={status.title}
        description={status.description}
        password={password}
        onPasswordChange={setPassword}
        onSubmit={submit}
        error={error}
        submitting={submitting}
        tone={tone}
        ready={isCardReady}
      />
    </main>
  );
}

import { useCallback, useEffect, useMemo, useState } from "react";
import { siteHomeNotificationEmptyPayload } from "./site-home-notification-static";
import { siteApiJson, type SiteApiHomeNotificationResponse } from "./site-public-api";
import { preloadImage } from "./site-image-preload";
import { resolveSitePublicAssetUrl } from "../app/site-public-asset";

const SITE_HOME_NOTIFICATION_STORAGE_PREFIX = "site-home-notification-seen";

function buildStorageKey(id: string) {
  return `${SITE_HOME_NOTIFICATION_STORAGE_PREFIX}:${id}`;
}

function readSeenVersion(id: string) {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    return window.localStorage.getItem(buildStorageKey(id));
  } catch {
    return null;
  }
}

function writeSeenVersion(id: string, version: string) {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(buildStorageKey(id), version);
  } catch {
    // Ignore storage write failures to avoid blocking storefront rendering.
  }
}

export function useSiteHomeNotification(isEnabled: boolean) {
  const [apiPayload, setApiPayload] = useState<SiteApiHomeNotificationResponse | null>(null);
  const [apiLoaded, setApiLoaded] = useState(false);
  const payload = useMemo(
    () => (
      apiPayload
        ? {
            id: apiPayload.id,
            version: apiPayload.version,
            enabled: apiPayload.enabled,
            delayMs: apiPayload.delay_ms,
            windowLabel: "УВЕДОМЛЕНИЕ",
            title: apiPayload.title,
            description: apiPayload.description,
            imageSrc: apiPayload.image_src,
            imageAlt: "",
            ctaLabel: apiPayload.cta_label,
            ctaHref: apiPayload.cta_href,
          }
        : siteHomeNotificationEmptyPayload
    ),
    [apiPayload],
  );
  const [isOpen, setIsOpen] = useState(false);
  // Показ уведомления требует двух условий: прошла задержка из настроек
  // и картинка успешно загрузилась. Иначе пользователь видит текст без
  // фотографии.
  const [delayElapsed, setDelayElapsed] = useState(false);
  const [imageReady, setImageReady] = useState(false);

  useEffect(() => {
    let isDisposed = false;
    siteApiJson<SiteApiHomeNotificationResponse>("/site/home/notification")
      .then((nextPayload) => {
        if (!isDisposed) {
          setApiPayload(nextPayload);
          setApiLoaded(true);
        }
      })
      .catch(() => {
        if (!isDisposed) {
          setApiPayload(null);
          setApiLoaded(true);
        }
      });
    return () => {
      isDisposed = true;
    };
  }, []);

  // Картинку уведомления грузим заранее, как только пришли данные: к моменту
  // показа она уже будет в кэше браузера. Адрес тот же, что и у SiteImage,
  // иначе браузер скачает её второй раз.
  useEffect(() => {
    if (!apiLoaded || !payload.enabled || !payload.imageSrc) {
      setImageReady(false);
      return undefined;
    }
    if (readSeenVersion(payload.id) === payload.version) {
      setImageReady(false);
      return undefined;
    }
    let isDisposed = false;
    setImageReady(false);
    void preloadImage(resolveSitePublicAssetUrl(payload.imageSrc))
      .then(() => {
        if (!isDisposed) {
          setImageReady(true);
        }
      })
      .catch(() => {
        if (!isDisposed) {
          setImageReady(false);
        }
      });
    return () => {
      isDisposed = true;
    };
  }, [apiLoaded, payload]);

  // Задержка отсчитывается от загрузки данных, а не от готовности картинки:
  // уведомление показывается, когда выполнены оба условия.
  useEffect(() => {
    if (!apiLoaded || !isEnabled || !payload.enabled) {
      setDelayElapsed(false);
      return undefined;
    }
    if (readSeenVersion(payload.id) === payload.version) {
      setDelayElapsed(false);
      return undefined;
    }
    const timeoutId = window.setTimeout(() => {
      setDelayElapsed(true);
    }, Math.max(0, payload.delayMs));
    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [apiLoaded, isEnabled, payload]);

  useEffect(() => {
    if (!delayElapsed || !imageReady) {
      setIsOpen(false);
      return;
    }
    writeSeenVersion(payload.id, payload.version);
    setIsOpen(true);
  }, [delayElapsed, imageReady, payload]);

  const dismiss = useCallback(() => {
    setIsOpen(false);
  }, []);

  return {
    payload,
    isOpen,
    dismiss,
  };
}

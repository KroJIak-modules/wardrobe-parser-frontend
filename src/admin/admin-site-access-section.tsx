import { useCallback, useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { API_BASE, authFetch, getAdminMeCached } from "../shared/admin-auth";
import { hasAnyAdminPermission } from "../shared/admin-permissions";
import { canEditAdminScope, canReadAdminScope } from "../shared/admin-permission-scopes";
import { IconEye, IconEyeOff } from "../shared/mono-icons";
import { ToggleSwitch } from "../shared/toggle-switch";
import { AdminSiteAccessPreview, SITE_ACCESS_PREVIEW_FRAMES } from "./admin-site-access-preview";
import {
  AdminSettingsInputFieldSkeleton,
  AdminSettingsLabelSkeleton,
  AdminSettingsPanelTitleSkeleton,
  AdminSettingsTextareaFieldSkeleton,
  SkeletonBlock,
} from "../shared/skeleton";

type SiteAccessSettings = {
  enabled: boolean;
  title: string;
  description: string;
  password: string;
  updated_at: string;
};

type GeneratedPassword = {
  password: string;
};

type Props = {
  pushToast: (message: string, type?: "success" | "error") => void;
};

const EMPTY_SETTINGS: SiteAccessSettings = {
  enabled: false,
  title: "",
  description: "",
  password: "",
  updated_at: "",
};

const AUTOSAVE_DELAY_MS = 650;

function settingsSignature(settings: SiteAccessSettings) {
  return JSON.stringify({
    enabled: settings.enabled,
    title: settings.title,
    description: settings.description,
    password: settings.password,
  });
}

async function readJsonOrError<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let detail = `Ошибка: ${response.status}`;
    try {
      const payload = (await response.json()) as { detail?: string };
      if (payload?.detail) detail = String(payload.detail);
    } catch {
      // ignore malformed error responses
    }
    throw new Error(detail);
  }
  return (await response.json()) as T;
}

export function AdminSiteAccessSkeleton() {
  return (
    <section className="card admin-settings-panel admin-site-access" aria-hidden="true">
      <div className="admin-settings-panel__head admin-site-access__head">
        <div className="admin-site-access__title">
          <AdminSettingsPanelTitleSkeleton />
          <div className="admin-site-access__status">
            <SkeletonBlock style={{ width: 74, height: 26, borderRadius: 999 }} />
            <SkeletonBlock style={{ width: 46, height: 26, borderRadius: 999 }} />
          </div>
        </div>
      </div>
      <div className="admin-site-access__body">
        <div className="admin-site-access__fields">
          <AdminSettingsInputFieldSkeleton className="admin-settings-field admin-site-access__field--short" />
          <AdminSettingsTextareaFieldSkeleton className="admin-settings-field" />
          <div className="admin-settings-field">
            <AdminSettingsLabelSkeleton />
            <SkeletonBlock className="admin-settings-skeleton-input" style={{ maxWidth: 320 }} />
          </div>
        </div>
        <div className="admin-site-access__preview-column">
          <div className="admin-site-access__preview">
            <AdminSettingsLabelSkeleton />
            <div className="admin-site-access__preview-frames">
              {(Object.keys(SITE_ACCESS_PREVIEW_FRAMES) as Array<keyof typeof SITE_ACCESS_PREVIEW_FRAMES>).map((variant) => {
                const frame = SITE_ACCESS_PREVIEW_FRAMES[variant];
                return (
                  <div
                    key={`site-access-skeleton-${variant}`}
                    className="admin-site-access__preview-frame"
                    data-variant={variant}
                    style={{ width: frame.width, height: frame.height }}
                  >
                    <SkeletonBlock className="admin-settings-skeleton-fill" />
                    <SkeletonBlock
                      style={{
                        position: "absolute",
                        left: "50%",
                        top: "50%",
                        transform: "translate(-50%, -50%)",
                        width: variant === "desktop" ? 300 : 140,
                        height: variant === "desktop" ? 112 : 160,
                        borderRadius: 12,
                        background: "#dfe5ee",
                        opacity: 0.92,
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function AdminSiteAccessSection({ pushToast }: Props) {
  const [draft, setDraft] = useState<SiteAccessSettings>(EMPTY_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [permissionsLoading, setPermissionsLoading] = useState(true);
  const [canRead, setCanRead] = useState(false);
  const [canEdit, setCanEdit] = useState(false);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const draftRef = useRef<SiteAccessSettings>(EMPTY_SETTINGS);
  const lastSavedSignatureRef = useRef(settingsSignature(EMPTY_SETTINGS));
  /** Подпись, которая уже не прошла проверку: повторно её не сохраняем. */
  const failedSignatureRef = useRef<string | null>(null);
  /** Подпись, для которой уже показывали предупреждение. */
  const warnedSignatureRef = useRef<string | null>(null);
  const saveSeqRef = useRef(0);
  const saveAbortControllerRef = useRef<AbortController | null>(null);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const response = await authFetch(`${API_BASE}/admin/site-content/access`);
      const payload = await readJsonOrError<SiteAccessSettings>(response);
      draftRef.current = payload;
      lastSavedSignatureRef.current = settingsSignature(payload);
      setDraft(payload);
    } catch (error) {
      pushToast(error instanceof Error ? error.message : "Не удалось загрузить защиту сайта", "error");
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    let active = true;
    void getAdminMeCached()
      .then((admin) => {
        if (!active) return;
        setCanRead(canReadAdminScope(admin, "control.site_access"));
        setCanEdit(canEditAdminScope(admin, "control.site_access"));
      })
      .finally(() => {
        if (active) setPermissionsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (canRead) {
      void loadSettings();
    }
  }, [canRead, loadSettings]);

  useEffect(() => {
    const reloadAfterSettingsTransfer = () => {
      // Discard any pending local draft so it cannot overwrite imported access settings.
      saveSeqRef.current += 1;
      saveAbortControllerRef.current?.abort();
      if (canRead) {
        void loadSettings();
      }
    };
    window.addEventListener("admin:settings-transfer-applied", reloadAfterSettingsTransfer);
    return () => window.removeEventListener("admin:settings-transfer-applied", reloadAfterSettingsTransfer);
  }, [canRead, loadSettings]);

  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  const saveSettings = useCallback(async (snapshot: SiteAccessSettings) => {
    const requestSeq = saveSeqRef.current + 1;
    saveSeqRef.current = requestSeq;
    const snapshotSignature = settingsSignature(snapshot);
    setSaving(true);
    try {
      saveAbortControllerRef.current?.abort();
      const controller = new AbortController();
      saveAbortControllerRef.current = controller;
      const response = await authFetch(`${API_BASE}/admin/site-content/access`, {
        method: "PUT",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: snapshot.enabled,
          title: snapshot.title,
          description: snapshot.description,
          password: snapshot.password,
        }),
      });
      await readJsonOrError<SiteAccessSettings>(response);
      if (requestSeq === saveSeqRef.current) {
        lastSavedSignatureRef.current = snapshotSignature;
        failedSignatureRef.current = null;
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        failedSignatureRef.current = snapshotSignature;
        pushToast(error instanceof Error ? error.message : "Не удалось сохранить защиту сайта", "error");
      }
    } finally {
      if (requestSeq === saveSeqRef.current) {
        setSaving(false);
      }
    }
  }, [pushToast]);

  useEffect(() => {
    if (!canEdit || loading || saving) {
      return;
    }
    const currentSignature = settingsSignature(draft);
    if (currentSignature === lastSavedSignatureRef.current) {
      return;
    }
    // Защиту нельзя включить без пароля: предупреждаем один раз и ждём,
    // пока пользователь введёт пароль, — иначе автосохранение заспамит тосты.
    if (draft.enabled && !draft.password.trim()) {
      if (warnedSignatureRef.current !== currentSignature) {
        warnedSignatureRef.current = currentSignature;
        pushToast("Укажите пароль для защиты сайта", "error");
      }
      return;
    }
    warnedSignatureRef.current = null;
    // Эта же подпись уже не сохранилась — не повторяем запрос по кругу.
    if (currentSignature === failedSignatureRef.current) {
      return;
    }
    const timeoutId = window.setTimeout(() => {
      void saveSettings(draftRef.current);
    }, AUTOSAVE_DELAY_MS);
    return () => window.clearTimeout(timeoutId);
  }, [canEdit, draft, loading, pushToast, saveSettings, saving]);

  const generatePassword = useCallback(async () => {
    if (!canEdit) return;
    setGenerating(true);
    try {
      const response = await authFetch(`${API_BASE}/admin/site-content/access/generate-password`, { method: "POST" });
      const payload = await readJsonOrError<GeneratedPassword>(response);
      setDraft((current) => ({ ...current, password: payload.password }));
      setPasswordVisible(true);
    } catch (error) {
      pushToast(error instanceof Error ? error.message : "Не удалось сгенерировать пароль", "error");
    } finally {
      setGenerating(false);
    }
  }, [canEdit, pushToast]);

  if (permissionsLoading) {
    return <AdminSiteAccessSkeleton />;
  }
  if (!canRead) {
    return null;
  }
  if (loading) {
    return <AdminSiteAccessSkeleton />;
  }

  // При выключенной защите настройки доступны только для просмотра.
  const isOff = !draft.enabled;

  return (
    <section className={`card admin-settings-panel admin-site-access${isOff ? " admin-site-access--off" : ""}`}>
      <div className="admin-settings-panel__head admin-site-access__head">
        <div className="admin-site-access__title">
          <h2>Пароль сайта</h2>
          <div className="admin-site-access__status">
            <span className={`status-pill ${draft.enabled ? "status-pill--ok" : "status-pill--muted"}`}>
              {draft.enabled ? "Включено" : "Выключено"}
            </span>
            <ToggleSwitch
              checked={draft.enabled}
              onChange={(checked) => setDraft((current) => ({ ...current, enabled: checked }))}
              disabled={loading || !canEdit}
              ariaLabel={draft.enabled ? "Выключить защиту сайта" : "Включить защиту сайта"}
              title={draft.enabled ? "Выключить защиту сайта" : "Включить защиту сайта"}
              className="admin-site-access__switch"
            />
          </div>
        </div>
      </div>

      <div className="admin-site-access__body">
      <div className="admin-site-access__fields">
        <label className="admin-settings-field admin-site-access__field--short">
          <span>Заголовок</span>
          <input
            className="input"
            value={draft.title}
            onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))}
            disabled={loading || !canEdit || isOff}
          />
        </label>
        <label className="admin-settings-field">
          <span>Описание</span>
          <textarea
            value={draft.description}
            onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))}
            disabled={loading || !canEdit || isOff}
          />
        </label>
        <div className="admin-settings-field">
          <span>Пароль</span>
          <div className="admin-site-access__password">
            <div className="admin-site-access__password-input">
              <input
                className={`input${passwordVisible ? "" : " admin-site-access__password-input--masked"}`}
                type="text"
                name="site-access-code"
                autoComplete="off"
                aria-label="Пароль сайта"
                value={draft.password}
                onChange={(event) => setDraft((current) => ({ ...current, password: event.target.value }))}
                disabled={loading || !canEdit || isOff}
              />
              <button
                type="button"
                className="admin-site-access__icon-btn"
                onClick={() => setPasswordVisible((current) => !current)}
                disabled={loading || isOff}
                aria-label={passwordVisible ? "Скрыть пароль" : "Показать пароль"}
                title={passwordVisible ? "Скрыть пароль" : "Показать пароль"}
              >
                {passwordVisible ? <IconEyeOff className="icon-svg" /> : <IconEye className="icon-svg" />}
              </button>
              <button
                type="button"
                className="admin-site-access__icon-btn"
                onClick={() => void generatePassword()}
                disabled={loading || generating || !canEdit || isOff}
                aria-label="Сгенерировать пароль"
                title="Сгенерировать пароль"
              >
                <RotateCcw className="icon-svg" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="admin-site-access__preview-column">
        <AdminSiteAccessPreview title={draft.title} description={draft.description} dimmed={isOff} />
      </div>
      </div>
    </section>
  );
}

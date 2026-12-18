import { useRef, type ChangeEvent } from "react";
import { RotateCcw, Trash2 } from "lucide-react";
import { IconPlus } from "../shared/mono-icons";
import { AdminImageWithSkeleton } from "./admin-content-image";
import { MediaAddCardSkeleton } from "./admin-showcase-media-section";
import {
  AdminSettingsInputFieldSkeleton,
  AdminSettingsLabelSkeleton,
  AdminSettingsLineSkeleton,
  AdminSettingsPanelTitleSkeleton,
  AdminSettingsTextareaFieldSkeleton,
  SkeletonBlock,
} from "../shared/skeleton";
import type { AdminNotificationDraft, AdminNotificationItem } from "./hooks/use-admin-site-content";

type Props = {
  draft: AdminNotificationDraft;
  items: AdminNotificationItem[];
  readOnly?: boolean;
  dirty?: boolean;
  saving?: boolean;
  uploadingImage?: boolean;
  actionId?: number | null;
  onChange: (patch: Partial<AdminNotificationDraft>) => void;
  onUploadImage: (file: File) => Promise<void> | void;
  onCreate: () => Promise<void> | void;
  onResetSeenState: (notificationId: number) => Promise<void> | void;
  onDelete: (notificationId: number) => Promise<void> | void;
};

function formatNotificationDate(value: string): string {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function AdminSettingsNotificationSkeleton() {
  return (
    <div className="admin-settings-pane admin-settings-split-grid admin-settings-notifications-grid" aria-hidden="true">
      <section className="card admin-settings-panel">
        <div className="admin-settings-panel__head">
          <div>
            <AdminSettingsPanelTitleSkeleton />
          </div>
        </div>
        <div className="admin-settings-notification-form">
          <div className="admin-settings-form-grid">
            <AdminSettingsInputFieldSkeleton />
            <AdminSettingsTextareaFieldSkeleton />
            <div className="admin-settings-form-grid admin-settings-form-grid--two">
              <AdminSettingsInputFieldSkeleton />
              <AdminSettingsInputFieldSkeleton />
            </div>
          </div>
          <div className="admin-settings-field admin-settings-notification-photo">
            <AdminSettingsLabelSkeleton />
            <div className="admin-settings-notification-image">
              <div className="showcase-media-editor__add-card admin-settings-notification-image__add">
                <MediaAddCardSkeleton />
              </div>
            </div>
          </div>
          <div className="admin-settings-notification-form__actions">
            <SkeletonBlock className="admin-settings-skeleton-btn" />
          </div>
        </div>
      </section>

      <section className="card admin-settings-panel">
        <div className="admin-settings-panel__head">
          <div>
            <AdminSettingsPanelTitleSkeleton variant="medium" />
          </div>
        </div>
        <div className="admin-settings-notification-list">
          {Array.from({ length: 3 }).map((_, index) => (
            <article key={`notification-skeleton-${index}`} className="admin-settings-notification-card">
              <div className="admin-settings-notification-card__media">
                <SkeletonBlock className="admin-settings-skeleton-fill" />
              </div>
              <div className="admin-settings-notification-card__content">
                <div>
                  <AdminSettingsLineSkeleton width={`${42 + index * 11}%`} height={15} radius={6} />
                  <AdminSettingsLineSkeleton width={54} height={11} />
                </div>
                <AdminSettingsLineSkeleton width="94%" height={11} />
                <AdminSettingsLineSkeleton width="68%" height={11} />
                <AdminSettingsLineSkeleton width={`${58 + index * 12}px`} height={11} />
              </div>
              <div className="admin-settings-notification-card__actions">
                {[0, 1].map((buttonIndex) => (
                  <SkeletonBlock key={buttonIndex} style={{ width: 34, height: 34, borderRadius: "50%" }} />
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

export function AdminSettingsNotificationSection({
  draft,
  items,
  readOnly = false,
  dirty = false,
  saving = false,
  uploadingImage = false,
  actionId = null,
  onChange,
  onUploadImage,
  onCreate,
  onResetSeenState,
  onDelete,
}: Props) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const busy = readOnly || saving || uploadingImage || actionId !== null;

  const onPickFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";
    if (file) {
      onUploadImage(file);
    }
  };

  return (
    <div className="admin-settings-pane admin-settings-split-grid admin-settings-notifications-grid">
      <section className="card admin-settings-panel">
        <div className="admin-settings-panel__head">
          <div>
            <h2>Новое уведомление</h2>
          </div>
        </div>

          <div className="admin-settings-notification-form">
            <div className="admin-settings-form-grid">
            <label className="admin-settings-field">
              <span>Заголовок</span>
              <input
                className="input"
                value={draft.title}
                onChange={(event) => onChange({ title: event.target.value })}
                disabled={readOnly}
              />
            </label>

            <label className="admin-settings-field">
              <span>Описание</span>
              <textarea
                value={draft.description}
                onChange={(event) => onChange({ description: event.target.value })}
                disabled={readOnly}
              />
            </label>

            <div className="admin-settings-form-grid admin-settings-form-grid--two">
              <label className="admin-settings-field">
                <span>Текст кнопки</span>
                <input
                  className="input"
                  value={draft.buttonText}
                  onChange={(event) => onChange({ buttonText: event.target.value })}
                  disabled={readOnly}
                />
              </label>

              <label className="admin-settings-field">
                <span>Ссылка кнопки</span>
                <input
                  className="input"
                  value={draft.buttonUrl}
                  onChange={(event) => onChange({ buttonUrl: event.target.value })}
                  disabled={readOnly}
                />
              </label>
            </div>
            </div>

            <div className="admin-settings-field admin-settings-notification-photo">
              <span>Фото</span>
              <div className="admin-settings-notification-image">
                {draft.imagePreviewUrl ? (
                  <div className="admin-settings-notification-image__preview">
                    <AdminImageWithSkeleton src={draft.imagePreviewUrl} alt="" />
                  </div>
                ) : (
                  <button type="button" className="showcase-media-editor__add-card admin-settings-notification-image__add" onClick={() => inputRef.current?.click()} disabled={busy}>
                    <span className="showcase-media-editor__empty-state"><IconPlus className="icon-svg icon-svg--sm" /><strong>{uploadingImage ? "Загрузка..." : "Добавить фото"}</strong><span>PNG, JPG, WebP, GIF, SVG</span></span>
                  </button>
                )}
                {draft.imagePreviewUrl ? (
                  <button type="button" className="admin-settings-ghost-btn" onClick={() => inputRef.current?.click()} disabled={busy}>
                    {uploadingImage ? "Загрузка..." : "Заменить фото"}
                  </button>
                ) : null}
              </div>
            </div>
            <div className="admin-settings-notification-form__actions">
            <button type="button" onClick={onCreate} disabled={busy || !dirty}>
              {saving ? "Создание..." : "Создать уведомление"}
            </button>
          </div>
          <input ref={inputRef} type="file" accept="image/*" className="input-hidden" onChange={onPickFile} />
        </div>
      </section>

      <section className="card admin-settings-panel">
        <div className="admin-settings-panel__head">
          <div>
            <h3>Созданные уведомления</h3>
          </div>
        </div>

        <div className="admin-settings-notification-list">
          {items.length > 0 ? (
            items.map((item) => (
              <article key={item.id} className="admin-settings-notification-card">
                <div className="admin-settings-notification-card__media">
                  {item.imagePreviewUrl ? <AdminImageWithSkeleton src={item.imagePreviewUrl} alt="" /> : null}
                </div>
                <div className="admin-settings-notification-card__content">
                  <div>
                    <strong>{item.title}</strong>
                    <span className="muted">{formatNotificationDate(item.createdAt)}</span>
                  </div>
                  <p>{item.description}</p>
                  <span className="admin-settings-notification-card__button">{item.buttonText}</span>
                </div>
                <div className="admin-settings-notification-card__actions">
                  <button
                    type="button"
                    className="admin-settings-icon-btn"
                    onClick={() => onResetSeenState(item.id)}
                    disabled={busy}
                    title="Сбросить показ"
                    aria-label="Сбросить показ"
                  >
                    <RotateCcw className="icon-svg icon-svg--sm" />
                  </button>
                  <button
                    type="button"
                    className="admin-settings-icon-btn admin-settings-icon-btn--danger"
                    onClick={() => onDelete(item.id)}
                    disabled={busy}
                    title="Удалить уведомление"
                    aria-label="Удалить уведомление"
                  >
                    <Trash2 className="icon-svg icon-svg--sm" />
                  </button>
                </div>
              </article>
            ))
          ) : (
            <div className="admin-settings-history__empty">Уведомлений нет</div>
          )}
        </div>
      </section>
    </div>
  );
}

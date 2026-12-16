import { useEffect, useRef, useState, type ChangeEvent, type PointerEvent as ReactPointerEvent } from "react";
import { IconPlus } from "../shared/mono-icons";
import { formatBytes, formatMimeLabel, MediaTileContents } from "./admin-showcase-media-section";
import { ABOUT_PHOTO_LIMIT, type AdminAboutDraft } from "./hooks/use-admin-site-content";

type Props = {
  draft: AdminAboutDraft;
  loading?: boolean;
  saving?: boolean;
  uploadingPhoto?: boolean;
  onChangeText: (value: string) => void;
  onAddPhotos: (files: File[]) => Promise<void> | void;
  onRemovePhoto: (photoId: string) => void;
  onReorderPhotos: (photoId: string, targetId: string) => void;
};

export function AdminSettingsAboutSection({
  draft,
  loading = false,
  saving = false,
  uploadingPhoto = false,
  onChangeText,
  onAddPhotos,
  onRemovePhoto,
  onReorderPhotos,
}: Props) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const photoRefs = useRef(new Map<string, HTMLDivElement>());
  const [dragging, setDragging] = useState<{ id: string; pointerId: number; width: number; height: number; offsetX: number; offsetY: number; x: number; y: number } | null>(null);

  useEffect(() => {
    if (!dragging) return;
    const move = (event: PointerEvent) => {
      if (event.pointerId !== dragging.pointerId) return;
      setDragging((current) => current ? { ...current, x: event.clientX, y: event.clientY } : current);
      for (const [id, element] of photoRefs.current) {
        if (id === dragging.id) continue;
        const rect = element.getBoundingClientRect();
        if (event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom) {
          onReorderPhotos(dragging.id, id);
          break;
        }
      }
    };
    const end = (event: PointerEvent) => { if (event.pointerId === dragging.pointerId) setDragging(null); };
    const cancel = (event: KeyboardEvent) => { if (event.key === "Escape") setDragging(null); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    window.addEventListener("keydown", cancel);
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", end); window.removeEventListener("pointercancel", end); window.removeEventListener("keydown", cancel); };
  }, [dragging?.id, dragging?.pointerId, onReorderPhotos]);

  const startDrag = (event: ReactPointerEvent<HTMLDivElement>, id: string) => {
    if (loading || uploadingPhoto || event.button !== 0 || (event.target instanceof Element && event.target.closest("button"))) return;
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    setDragging({ id, pointerId: event.pointerId, width: rect.width, height: rect.height, offsetX: event.clientX - rect.left, offsetY: event.clientY - rect.top, x: event.clientX, y: event.clientY });
  };

  const onPickFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files ? [...event.target.files] : [];
    event.target.value = "";
    onAddPhotos(files);
  };

  return (
    <div className="admin-settings-pane">
      <div className="admin-settings-split-grid">
        <section className="card admin-settings-panel">
          <div className="admin-settings-panel__head">
            <div>
              <h2>Обо мне</h2>
            </div>
          </div>
          <div className="admin-settings-form-grid">
            <label className="admin-settings-field">
              <div className="admin-settings-field__head">
                <span>Текст блока</span>
              </div>
              <textarea
                value={draft.text}
                onChange={(event) => onChangeText(event.target.value)}
                disabled={loading}
              />
            </label>
          </div>
        </section>

        <section className="card admin-settings-panel">
          <div className="admin-settings-panel__head">
            <div>
              <h3>Фотографии</h3>
            </div>
          </div>

          <div className="showcase-media-editor__carousel-grid showcase-media-editor__carousel-grid--about">
            {draft.photos.map((photo, index) => (
              <div key={photo.id} ref={(element) => { if (element) photoRefs.current.set(photo.id, element); else photoRefs.current.delete(photo.id); }} className={`showcase-media-editor__carousel-card${dragging?.id === photo.id ? " showcase-media-editor__carousel-card--about-dragging" : ""}`} onPointerDown={(event) => startDrag(event, photo.id)}>
                <MediaTileContents label={`Удалить ${photo.name}`} onRemove={() => onRemovePhoto(photo.id)} disabled={loading || uploadingPhoto} metadata={<><span>{formatMimeLabel({ mimeType: photo.mimeType, mediaKind: "image" })}</span><span>{formatBytes(photo.byteSize)}</span></>}>
                  <img className="showcase-media-editor__preview-media" src={photo.previewUrl} alt={photo.name} />
                </MediaTileContents>
                <div className="admin-settings-about-keyboard-reorder"><button type="button" disabled={loading || index === 0} onClick={() => onReorderPhotos(photo.id, draft.photos[index - 1].id)}>Переместить выше</button><button type="button" disabled={loading || index === draft.photos.length - 1} onClick={() => onReorderPhotos(photo.id, draft.photos[index + 1].id)}>Переместить ниже</button></div>
              </div>
            ))}

            {draft.photos.length < ABOUT_PHOTO_LIMIT ? (
              <button type="button" className="showcase-media-editor__add-card" onClick={() => inputRef.current?.click()} disabled={uploadingPhoto || loading}>
                <span className="showcase-media-editor__empty-state"><IconPlus className="icon-svg icon-svg--sm" /><strong>{uploadingPhoto ? "Загрузка..." : "Добавить фото"}</strong><span>{`${ABOUT_PHOTO_LIMIT - draft.photos.length} мест свободно`}</span></span>
              </button>
            ) : null}
          </div>

          {dragging && (() => { const photo = draft.photos.find((item) => item.id === dragging.id); return photo ? <div className="showcase-media-editor__carousel-card showcase-media-editor__carousel-card--overlay" style={{ width: dragging.width, height: dragging.height, left: dragging.x - dragging.offsetX, top: dragging.y - dragging.offsetY }}><img className="showcase-media-editor__preview-media" src={photo.previewUrl} alt="" /><div className="showcase-media-editor__card-meta"><span>{formatMimeLabel({ mimeType: photo.mimeType, mediaKind: "image" })}</span><span>{formatBytes(photo.byteSize)}</span></div></div> : null; })()}

          <input ref={inputRef} type="file" accept="image/*" multiple className="input-hidden" onChange={onPickFiles} />
        </section>
      </div>
    </div>
  );
}

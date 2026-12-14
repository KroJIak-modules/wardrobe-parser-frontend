import {
  useCallback,
  useEffect,
  useId,
  useRef,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { X } from "lucide-react";
import { useAdminBodyScrollLock } from "../admin/hooks/use-admin-body-scroll-lock";

export type AdminModalProps = {
  /** Открыто ли окно. Закрытое окно не рисуется. */
  open: boolean;
  /** Заголовок окна слева сверху. */
  title?: ReactNode;
  /** Закрытие: крестик, Escape, клик вне окна. */
  onClose: () => void;
  /** Содержимое окна. */
  children?: ReactNode;
  /** Кнопки внизу справа. */
  footer?: ReactNode;
  /** Дополнительный класс окна: ширина, опасный стиль. */
  className?: string;
  /** Закрытие запрещено — идёт сохранение. */
  closeDisabled?: boolean;
  /** Закрывать ли кликом вне окна. */
  closeOnBackdrop?: boolean;
  /** Закрывать ли по Escape. */
  closeOnEscape?: boolean;
  /** Идентификатор элемента с подписью окна, если заголовок не текстовый. */
  labelledBy?: string;
};

const FOCUSABLE_SELECTOR = [
  "button:not(:disabled)",
  "input:not(:disabled)",
  "textarea:not(:disabled)",
  "select:not(:disabled)",
  "[href]",
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

/**
 * Модальное окно админки.
 *
 * Общие правила живут здесь, а не в каждом окне: заголовок слева сверху и
 * крестик справа, кнопки внизу справа, блокировка прокрутки страницы под
 * окном, закрытие по Escape, по клику вне окна и по крестику, а также
 * удержание фокуса внутри окна.
 */
export function AdminModal({
  open,
  title,
  onClose,
  children,
  footer,
  className,
  closeDisabled,
  closeOnBackdrop,
  closeOnEscape,
  labelledBy,
}: AdminModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const generatedTitleId = useId();
  const titleId = labelledBy ?? (title ? generatedTitleId : undefined);

  useAdminBodyScrollLock(open);

  const requestClose = useCallback(() => {
    if (closeDisabled) {
      return;
    }
    onClose();
  }, [closeDisabled, onClose]);

  // Фокус внутри окна и возврат его на место после закрытия.
  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus();
    return () => {
      if (previouslyFocused?.isConnected) {
        previouslyFocused.focus();
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open || closeOnEscape === false) {
      return undefined;
    }
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }
      event.stopPropagation();
      requestClose();
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open, closeOnEscape, requestClose]);

  const handleDialogKeyDown = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Tab") {
      return;
    }
    const elements = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ?? []);
    if (!elements.length) {
      event.preventDefault();
      dialogRef.current?.focus();
      return;
    }
    const first = elements[0];
    const last = elements[elements.length - 1];
    const inside = dialogRef.current?.contains(document.activeElement);
    if (event.shiftKey && (document.activeElement === first || !inside)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !inside)) {
      event.preventDefault();
      first.focus();
    }
  }, []);

  const handleBackdropMouseDown = useCallback((event: MouseEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || closeOnBackdrop === false) {
      return;
    }
    requestClose();
  }, [closeOnBackdrop, requestClose]);

  if (!open) {
    return null;
  }

  return (
    <div className="modal-backdrop" onMouseDown={handleBackdropMouseDown}>
      <div
        ref={dialogRef}
        className={["modal", "admin-modal", className].filter(Boolean).join(" ")}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={handleDialogKeyDown}
      >
        <div className="modal-head">
          {title ? (
            <h2 id={titleId} className="admin-modal__title">{title}</h2>
          ) : (
            <span className="admin-modal__title" />
          )}
          <button
            type="button"
            className="admin-modal__close"
            onClick={requestClose}
            disabled={closeDisabled}
            aria-label="Закрыть"
            title="Закрыть"
          >
            <X className="icon-svg" aria-hidden="true" />
          </button>
        </div>
        <div className="admin-modal__body">{children}</div>
        {footer ? <div className="admin-modal__footer">{footer}</div> : null}
      </div>
    </div>
  );
}

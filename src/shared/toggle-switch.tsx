import type { ReactNode } from "react";

export type ToggleSwitchStatusTone = "ok" | "warn" | "muted" | "info";

export type ToggleSwitchProps = {
  /** Текущее состояние: переключатель сам показывает «включено/выключено». */
  checked: boolean;
  onChange: (checked: boolean) => void;
  /**
   * Подпись: что именно переключается («Участие в синхронизации»).
   * Текст «Включен/Выключен» здесь не нужен — состояние читается с переключателя.
   */
  label?: ReactNode;
  /**
   * Статус рядом с переключателем. Нужен только там, где состояние нельзя
   * прочитать с самого переключателя (например, «Частично включено»).
   */
  status?: ReactNode;
  statusTone?: ToggleSwitchStatusTone;
  disabled?: boolean;
  title?: string;
  /** Подпись для скринридера, если нет видимой подписи. */
  ariaLabel?: string;
  id?: string;
  /** Дополнительный класс для корня (например, для выравнивания в карточке). */
  className?: string;
};

/**
 * Переключатель вкл/выкл.
 *
 * Единый компонент вместо повторяющейся разметки `.ui-switch`: состояние
 * читается визуально (зелёный трек — включено, серый — выключено), поэтому
 * рядом с ним нет текста «Включен/Выключен». Подпись называет объект, а
 * `status` используется для неоднозначных состояний.
 */
export function ToggleSwitch({
  checked,
  onChange,
  label,
  status,
  statusTone = "muted",
  disabled,
  title,
  ariaLabel,
  id,
  className,
}: ToggleSwitchProps) {
  const rootClassName = ["ui-switch", "ui-switch--compact", className].filter(Boolean).join(" ");
  return (
    <label className={rootClassName} title={title}>
      <input
        type="checkbox"
        id={id}
        checked={checked}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="ui-switch-track">
        <span className="ui-switch-thumb" />
      </span>
      {label ? <span className="ui-switch-text">{label}</span> : null}
      {status ? <span className={`ui-switch-status ui-switch-status--${statusTone}`}>{status}</span> : null}
    </label>
  );
}

import type { ReactNode } from "react";

export type ToggleSwitchProps = {
  /** Текущее состояние: переключатель сам показывает «включено/выключено». */
  checked: boolean;
  onChange: (checked: boolean) => void;
  /**
   * Подпись: что именно переключается («Участие в синхронизации»).
   * Текст «Включен/Выключен» здесь не нужен — состояние читается с переключателя.
   */
  label?: ReactNode;
  disabled?: boolean;
  title?: string;
  /** Мгновенная подсказка при наведении; если не задана, используется title. */
  tooltip?: string;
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
 * рядом с ним нет текста «Включен/Выключен». Подпись называет объект.
 */
export function ToggleSwitch({
  checked,
  onChange,
  label,
  disabled,
  title,
  tooltip,
  ariaLabel,
  id,
  className,
}: ToggleSwitchProps) {
  const rootClassName = ["ui-switch", "ui-switch--compact", className].filter(Boolean).join(" ");
  return (
    <label className={rootClassName} data-tooltip={tooltip ?? title}>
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
    </label>
  );
}

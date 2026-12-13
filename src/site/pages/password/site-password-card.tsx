import type { FormEvent, RefObject } from "react";
import { siteTelegramHref } from "../../app/site-static-content";

type Props = {
  title: string;
  description: string;
  password: string;
  onPasswordChange: (value: string) => void;
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  error?: string | null;
  submitting?: boolean;
  /** Тон текста: тёмный фон — светлый текст, светлый — тёмный. */
  tone?: "light" | "dark";
  /** Пока карточка не готова, она прозрачна (на сайте — пока не понят тон фона). */
  ready?: boolean;
  /** Превью в админке: поле только для показа, отправки нет. */
  readOnly?: boolean;
  cardRef?: RefObject<HTMLFormElement | null>;
};

function LockIcon() {
  return (
    <svg viewBox="0 0 11 16" className="site-password-card__field-icon" aria-hidden="true">
      <path
        d="M2.2 6.7V4.2C2.2 1.9 3.6.5 5.5.5s3.3 1.4 3.3 3.7v2.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <rect x="1" y="6.2" width="9" height="8.8" rx="2.1" fill="currentColor" opacity="0.72" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg viewBox="0 0 9 18" className="site-password-card__arrow-icon" aria-hidden="true">
      <path d="M1 1.5L7.8 9L1 16.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Карточка экрана пароля витрины.
 *
 * Общий компонент для сайта и для превью в админке: правка текста
 * в админке и на витрине всегда показывается одинаково.
 */
export function SitePasswordCard({
  title,
  description,
  password,
  onPasswordChange,
  onSubmit,
  error,
  submitting,
  tone = "dark",
  ready = true,
  readOnly = false,
  cardRef,
}: Props) {
  return (
    <form
      ref={cardRef}
      className={ready ? "site-password-card site-password-card--ready" : "site-password-card site-password-card--pending"}
      data-tone={tone}
      onSubmit={onSubmit}
    >
      {title ? <h1 className="site-password-card__title">{title}</h1> : null}
      {description ? <p className="site-password-card__description">{description}</p> : null}
      <label className={error ? "site-password-card__field site-password-card__field--error" : "site-password-card__field"}>
        <LockIcon />
        <input
          value={password}
          onChange={(event) => onPasswordChange(event.target.value)}
          type="text"
          name="site-access-code"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          placeholder="Введите пароль"
          disabled={submitting}
          readOnly={readOnly}
          aria-label="Введите пароль"
        />
        <button type="submit" disabled={submitting} aria-label="Войти">
          <ArrowIcon />
        </button>
      </label>
      {error ? <p className="site-password-card__error">{error}</p> : null}
      <a
        className="site-password-card__telegram"
        href={siteTelegramHref}
        target="_blank"
        rel="noreferrer"
      >
        Telegram
      </a>
    </form>
  );
}

import type { ReactNode } from "react";
import { TagRemoveButton } from "./tag-remove-button";

type TagPillProps = {
  children: ReactNode;
  disabled?: boolean;
  onRemove?: () => void;
  removeLabel?: string;
};

export function TagPill({ children, disabled = false, onRemove, removeLabel }: TagPillProps) {
  const canRemove = !disabled && Boolean(onRemove);
  return (
    <span className={canRemove ? "tag tag--with-action" : "tag tag--muted"}>
      <span>{children}</span>
      {canRemove ? (
        <TagRemoveButton
          onClick={onRemove}
          aria-label={removeLabel ?? `Удалить ${String(children)}`}
        />
      ) : null}
    </span>
  );
}

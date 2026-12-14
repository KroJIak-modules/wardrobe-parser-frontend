import type { ChangeEvent, RefObject } from "react";
import { AdminSectionSkeleton } from "../shared/skeleton";

type Props = {
  settingsExportInProgress: boolean;
  settingsImportInProgress: boolean;
  settingsResetInProgress: boolean;
  resetConfirmOpen: boolean;
  pendingImport: unknown | null;
  onExportSettings: () => Promise<void>;
  onOpenImportDialog: () => void;
  settingsImportInputRef: RefObject<HTMLInputElement | null>;
  onImportSettingsFile: (event: ChangeEvent<HTMLInputElement>) => Promise<void>;
  onCancelImportSettings: () => void;
  onConfirmImportSettings: () => Promise<void>;
  onRequestResetSettings: () => void;
  onCancelResetSettings: () => void;
  onConfirmResetSettings: () => Promise<void>;
  canRead: boolean;
  canEdit: boolean;
};

export function AdminSettingsTransferSection({
  settingsExportInProgress,
  settingsImportInProgress,
  settingsResetInProgress,
  resetConfirmOpen,
  pendingImport,
  onExportSettings,
  onOpenImportDialog,
  settingsImportInputRef,
  onImportSettingsFile,
  onCancelImportSettings,
  onConfirmImportSettings,
  onRequestResetSettings,
  onCancelResetSettings,
  onConfirmResetSettings,
  canRead,
  canEdit,
}: Props) {
  if (!canRead) {
    return null;
  }
  return (
    <>
      {settingsExportInProgress || settingsImportInProgress || settingsResetInProgress ? <AdminSectionSkeleton rows={2} /> : null}
      <p className="muted">
        Экспортируются переносимые настройки: роли и права, ценообразование вместе с тарифами поставщиков и правилами SVC,
        источники и их конфигурация, правила веса, структура каталога (фильтры, категории витрины, кастомные каталоги),
        текстовый контент сайта («Обо мне», вопросы, уведомление на главной), настройки защиты с паролем и период автосинхронизации.
        Не переносятся: товары, бренды и дизайнеры каталога, изображения и другое медиа, пользователи и пароли администраторов,
        история синхронизаций и ручные привязки товаров.
      </p>
      <div className="settings-transfer-actions">
        <button type="button" onClick={() => void onExportSettings()} disabled={settingsExportInProgress || settingsImportInProgress || settingsResetInProgress}>
          {settingsExportInProgress ? "Экспорт..." : "Экспорт"}
        </button>
        <button type="button" onClick={onOpenImportDialog} disabled={!canEdit || settingsExportInProgress || settingsImportInProgress || settingsResetInProgress}>
          {settingsImportInProgress ? "Импорт..." : "Импорт"}
        </button>
        <button type="button" className="topbar-cta--danger" onClick={onRequestResetSettings} disabled={!canEdit || settingsExportInProgress || settingsImportInProgress || settingsResetInProgress || Boolean(pendingImport)}>
          {settingsResetInProgress ? "Сброс..." : "Сброс настроек"}
        </button>
        <input
          ref={settingsImportInputRef}
          type="file"
          accept="application/json,.json"
          className="input-hidden"
          onChange={(event) => void onImportSettingsFile(event)}
        />
      </div>
      {pendingImport ? (
        <div className="modal-backdrop" onClick={onCancelImportSettings}>
          <div className="modal modal--danger-confirm" onClick={(event) => event.stopPropagation()}>
            <div className="modal-head">
              <h3>Импорт настроек</h3>
            </div>
            <p className="muted">
              Импорт заменит настройки на сервере: источники, тарифы, правила веса, структуру каталога и текстовый контент. Бренды и дизайнеры каталога, изображения и другое медиа не затрагиваются. Отсутствующие в файле источники и тарифы будут удалены. Файл содержит пароль доступа к сайту в открытом виде.
            </p>
            <div className="settings-transfer-actions">
              <button type="button" onClick={onCancelImportSettings} disabled={settingsImportInProgress}>Отменить</button>
              <button type="button" className="topbar-cta--danger" onClick={() => void onConfirmImportSettings()} disabled={settingsImportInProgress}>
                {settingsImportInProgress ? "Импорт..." : "Импортировать"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {resetConfirmOpen ? (
        <div className="modal-backdrop" onClick={onCancelResetSettings}>
          <div className="modal modal--danger-confirm" onClick={(event) => event.stopPropagation()}>
            <div className="modal-head">
              <h3>Сброс настроек</h3>
            </div>
            <p className="muted">
              Сброс заменит цены, тарифы, настройки источников, правила веса, пароль сайта, текст «Обо мне» и FAQ значениями по умолчанию. Бренды и дизайнеры каталога не затрагиваются. Это действие необратимо.
            </p>
            <div className="settings-transfer-actions">
              <button type="button" onClick={onCancelResetSettings} disabled={settingsResetInProgress}>Отменить</button>
              <button type="button" className="topbar-cta--danger" onClick={() => void onConfirmResetSettings()} disabled={settingsResetInProgress}>
                Сбросить
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

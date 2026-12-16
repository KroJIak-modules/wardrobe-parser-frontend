import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { AdminQuestionDraft } from "./hooks/use-admin-site-content";
import { ToggleSwitch } from "../shared/toggle-switch";

type Props = {
  questions: AdminQuestionDraft[];
  loading?: boolean;
  onAddQuestion: () => string;
  onUpdateQuestion: (questionId: string, patch: Partial<AdminQuestionDraft>) => void;
  onMoveQuestion: (questionId: string, direction: -1 | 1) => void;
  onDeleteQuestion: (questionId: string) => void;
};

export function AdminSettingsQuestionsSection({
  questions,
  loading = false,
  onAddQuestion,
  onUpdateQuestion,
  onMoveQuestion,
  onDeleteQuestion,
}: Props) {
  const [openQuestionId, setOpenQuestionId] = useState<string | null>(null);

  const toggleOpen = (questionId: string) => {
    setOpenQuestionId((prev) => (prev === questionId ? null : questionId));
  };

  return (
    <div className="admin-settings-pane">
      <section className="card admin-settings-panel">
        <div className="admin-settings-panel__head">
          <div>
            <h2>Вопросы</h2>
          </div>
          <div className="admin-settings-panel__actions">
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                const nextId = onAddQuestion();
                setOpenQuestionId(nextId);
              }}
            >
              Добавить вопрос
            </button>
          </div>
        </div>

        <div className="admin-settings-question-list">
          {questions.map((item, index) => {
            const isOpen = openQuestionId === item.id;
            return (
              <article key={item.id} className={isOpen ? "admin-settings-question admin-settings-question--open" : "admin-settings-question"}>
                <div className="admin-settings-question__header">
                  <div className="admin-settings-question__move">
                    <button type="button" aria-label="Переместить вопрос выше" title="Переместить выше" onClick={() => onMoveQuestion(item.id, -1)} disabled={loading || index === 0}><ChevronUp size={20} /></button>
                    <button type="button" aria-label="Переместить вопрос ниже" title="Переместить ниже" onClick={() => onMoveQuestion(item.id, 1)} disabled={loading || index === questions.length - 1}><ChevronDown size={20} /></button>
                  </div>
                <button
                  type="button"
                  className="admin-settings-question__head"
                  onClick={() => toggleOpen(item.id)}
                  aria-expanded={isOpen}
                >
                  <div className="admin-settings-question__title-wrap">
                    <strong>{item.question.trim() || `Новый вопрос ${index + 1}`}</strong>
                    <span className="muted">{item.answer.trim() ? `${item.answer.trim().length} символов в ответе` : "Ответ пустой"}</span>
                  </div>
                  <ChevronDown className={isOpen ? "admin-settings-question__chevron is-open" : "admin-settings-question__chevron"} aria-hidden="true" />
                </button>
                </div>

                {isOpen ? (
                  <div className="admin-settings-question__body">
                    <div className="admin-settings-question__switches">
                      <ToggleSwitch
                        checked={item.isEnabled}
                        onChange={(checked) => onUpdateQuestion(item.id, { isEnabled: checked })}
                        disabled={loading}
                        label="Показывать вопрос"
                      />

                      <ToggleSwitch
                        checked={item.isExpandedByDefault}
                        onChange={(checked) => onUpdateQuestion(item.id, { isExpandedByDefault: checked })}
                        disabled={loading}
                        label="Развернуть по умолчанию"
                      />
                    </div>

                    <div className="admin-settings-question__actions">
                      <button type="button" className="topbar-cta--danger" onClick={() => onDeleteQuestion(item.id)} disabled={loading}>
                        Удалить
                      </button>
                    </div>

                    <label className="admin-settings-field">
                      <span>Вопрос</span>
                      <input
                        className="input"
                        value={item.question}
                        onChange={(event) => onUpdateQuestion(item.id, { question: event.target.value })}
                        disabled={loading}
                      />
                    </label>

                    <label className="admin-settings-field">
                      <div className="admin-settings-field__head">
                        <span>Ответ</span>
                      </div>
                      <textarea
                        value={item.answer}
                        onChange={(event) => onUpdateQuestion(item.id, { answer: event.target.value })}
                        disabled={loading}
                      />
                    </label>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}

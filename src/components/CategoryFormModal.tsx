import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  AppWindow,
  FolderKanban,
  Gamepad2,
  ImagePlus,
  Keyboard,
  Upload,
  X,
} from 'lucide-react';
import type {
  CustomCategory,
  LibraryItemType,
  ToastItem,
} from '../types/bridge';
import {
  buildOverlayShortcutFromEvent,
  formatOverlayShortcutLabel,
} from '../utils/overlay';

export interface CategoryFormValues {
  name: string;
  defaultItemType: LibraryItemType;
  coverDataUrl: string | null;
  shortcut: string | null;
}

interface CategoryFormModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  initialCategory: CustomCategory | null;
  existingCategories: CustomCategory[];
  onClose: () => void;
  onSubmit: (values: CategoryFormValues) => Promise<void>;
  onToast?: (message: string, tone?: ToastItem['tone']) => void;
}

const MAX_COVER_BYTES = 4 * 1024 * 1024;

function buildInitialCategoryValues(
  mode: 'create' | 'edit',
  initialCategory: CustomCategory | null
): CategoryFormValues {
  if (mode === 'edit' && initialCategory) {
    return {
      name: initialCategory.name,
      defaultItemType:
        initialCategory.defaultItemType === 'game' ? 'game' : 'app',
      coverDataUrl: initialCategory.coverDataUrl ?? null,
      shortcut: initialCategory.shortcut ?? null,
    };
  }
  return {
    name: '',
    defaultItemType: 'app',
    coverDataUrl: null,
    shortcut: null,
  };
}

export const CategoryFormModal: React.FC<CategoryFormModalProps> = ({
  isOpen,
  mode,
  initialCategory,
  existingCategories,
  onClose,
  onSubmit,
  onToast,
}) => {
  const [values, setValues] = useState<CategoryFormValues>(() =>
    buildInitialCategoryValues(mode, initialCategory)
  );
  const [nameError, setNameError] = useState<string | null>(null);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isRecordingShortcut, setIsRecordingShortcut] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const titleId = useId();
  const nameId = useId();

  useEffect(() => {
    if (isOpen) {
      setValues(buildInitialCategoryValues(mode, initialCategory));
      setNameError(null);
      setCoverError(null);
      setIsDragOver(false);
      setIsRecordingShortcut(false);
      setIsSubmitting(false);
      window.setTimeout(() => {
        nameInputRef.current?.focus();
      }, 20);
    }
  }, [isOpen, mode, initialCategory]);

  const loadImageFileAsCover = useCallback(
    (file: File, source: 'upload' | 'paste' | 'drop') => {
      if (!file.type.startsWith('image/')) {
        setCoverError('Оберіть файл зображення (PNG, JPG, WebP)');
        return;
      }
      if (file.size > MAX_COVER_BYTES) {
        setCoverError('Розмір обкладинки не повинен перевищувати 4 МБ');
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setCoverError(null);
          setValues((prev) => ({ ...prev, coverDataUrl: reader.result as string }));
          if (source === 'paste') {
            onToast?.('Обкладинку вставлено з буфера', 'success');
          }
        }
      };
      reader.onerror = () => {
        setCoverError('Не вдалося прочитати вибране зображення');
      };
      reader.readAsDataURL(file);
    },
    [onToast]
  );

  useEffect(() => {
    if (!isOpen) return;

    const handlePaste = (e: ClipboardEvent) => {
      const items = Array.from(e.clipboardData?.items ?? []);
      const imageItem = items.find((item) => item.type.startsWith('image/'));
      if (!imageItem) return;

      const file = imageItem.getAsFile();
      if (!file) return;
      e.preventDefault();
      loadImageFileAsCover(file, 'paste');
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [isOpen, loadImageFileAsCover]);

  useEffect(() => {
    if (!isRecordingShortcut) return;

    const handleCaptureKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.code === 'Escape') {
        setIsRecordingShortcut(false);
        return;
      }

      const built = buildOverlayShortcutFromEvent(e);
      if (!built) return;

      setIsRecordingShortcut(false);
      setValues((prev) => ({ ...prev, shortcut: built }));
    };

    window.addEventListener('keydown', handleCaptureKeyDown, true);
    return () => window.removeEventListener('keydown', handleCaptureKeyDown, true);
  }, [isRecordingShortcut]);

  const conflictingCategory = values.shortcut
    ? existingCategories.find(
        (cat) =>
          cat.id !== (mode === 'edit' ? initialCategory?.id : undefined) &&
          cat.shortcut === values.shortcut
      ) ?? null
    : null;

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = values.name.trim();
    if (!trimmedName) {
      setNameError('Вкажіть назву категорії');
      nameInputRef.current?.focus();
      return;
    }
    if (trimmedName.length > 60) {
      setNameError('Назва категорії не повинна перевищувати 60 символів');
      nameInputRef.current?.focus();
      return;
    }

    const normalizedCandidate = trimmedName.toLocaleLowerCase('uk-UA');
    const duplicate = existingCategories.some(
      (cat) =>
        cat.id !== initialCategory?.id &&
        cat.name.trim().toLocaleLowerCase('uk-UA') === normalizedCandidate
    );
    if (duplicate) {
      setNameError('Категорія з такою назвою вже існує');
      nameInputRef.current?.focus();
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit({
        name: trimmedName,
        defaultItemType: values.defaultItemType,
        coverDataUrl: values.coverDataUrl,
        shortcut: values.shortcut,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--siena-backdrop)] backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      data-testid="category-form-modal"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[640px] max-h-[90vh] flex flex-col rounded-2xl bg-[var(--siena-surface)] border border-[var(--siena-border-strong)] shadow-[var(--siena-shadow-modal)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--siena-border)] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[rgba(var(--siena-accent-rgb),0.12)] border border-[rgba(var(--siena-accent-rgb),0.3)] flex items-center justify-center shrink-0">
              <FolderKanban
                className="w-4 h-4 text-[var(--siena-accent)]"
                aria-hidden="true"
              />
            </div>
            <h2
              id={titleId}
              className="text-[17px] font-semibold text-[var(--siena-text)] truncate"
            >
              {mode === 'edit' ? 'Редагувати категорію' : 'Нова категорія'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити вікно"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--siena-text-muted)] hover:text-[var(--siena-text)] hover:bg-[var(--siena-hover-overlay)] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 overflow-y-auto px-6 py-5">
            <div className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-6">
              {/* Left Column: Optional Cover Art */}
              <div className="flex flex-col gap-2.5">
                <span className="text-[12.5px] font-medium text-[var(--siena-text-secondary)]">
                  Обкладинка категорії (необов’язково)
                </span>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragOver(true);
                  }}
                  onDragLeave={() => setIsDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragOver(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) {
                      loadImageFileAsCover(file, 'drop');
                    }
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  aria-label="Завантажити або перетягнути обкладинку категорії"
                  className={`relative aspect-[3/4] rounded-xl overflow-hidden bg-[var(--siena-surface-inset)] border transition-all cursor-pointer group ${
                    isDragOver
                      ? 'border-[var(--siena-accent)] ring-2 ring-[rgba(var(--siena-accent-rgb),0.3)]'
                      : 'border-[var(--siena-border)] hover:border-[rgba(var(--siena-accent-rgb),0.6)]'
                  }`}
                >
                  {values.coverDataUrl ? (
                    <img
                      src={values.coverDataUrl}
                      alt={values.name || 'Обкладинка категорії'}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-[radial-gradient(ellipse_at_50%_24%,rgba(var(--siena-accent-rgb),0.18),rgba(11,13,18,0.96)_72%)] light:bg-[radial-gradient(ellipse_at_50%_24%,rgba(var(--siena-accent-rgb),0.18),rgba(234,238,245,0.98)_72%)] flex flex-col items-center justify-center p-4 text-center">
                      <ImagePlus
                        className="w-7 h-7 text-[rgba(var(--siena-accent-rgb),0.75)] mb-2"
                        aria-hidden="true"
                      />
                      <span className="text-[12px] font-medium text-[var(--siena-text-secondary)] leading-snug">
                        Авто-обкладинка
                      </span>
                    </div>
                  )}

                  <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center p-3 text-center">
                    <ImagePlus
                      className="w-5 h-5 text-[var(--siena-accent)] mb-1.5"
                      aria-hidden="true"
                    />
                    <span className="text-[12px] font-medium text-slate-100">
                      Натисніть або перетягніть фото
                    </span>
                    <span className="text-[10.5px] text-slate-300 mt-0.5">
                      або Ctrl+V з буфера
                    </span>
                  </div>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      loadImageFileAsCover(file, 'upload');
                    }
                    e.target.value = '';
                  }}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full px-3 py-1.5 rounded-lg bg-[var(--siena-surface-2)] hover:bg-[var(--siena-surface-2-hover)] border border-[var(--siena-border)] text-[12px] font-medium text-[var(--siena-text-secondary)] inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Завантажити фото</span>
                </button>

                {values.coverDataUrl && (
                  <button
                    type="button"
                    data-testid="category-remove-cover-btn"
                    onClick={() =>
                      setValues((prev) => ({ ...prev, coverDataUrl: null }))
                    }
                    className="w-full px-3 py-1 rounded-lg bg-transparent hover:bg-[var(--siena-hover-overlay)] text-[11.5px] text-[var(--siena-text-muted)] hover:text-[var(--siena-text)] transition-colors"
                  >
                    Прибрати обкладинку
                  </button>
                )}

                <p className="text-[11px] text-[var(--siena-text-muted)] leading-snug">
                  Якщо не вибрано — автоматично показується обкладинка
                  останнього запущеного елемента
                </p>

                {coverError && (
                  <p className="text-[11.5px] text-rose-400 light:text-rose-600 leading-snug">
                    {coverError}
                  </p>
                )}
              </div>

              {/* Right Column: Name & Default Item Type */}
              <div className="flex flex-col gap-5">
                <div>
                  <label
                    htmlFor={nameId}
                    className="block text-[12.5px] font-medium text-[var(--siena-text-secondary)] mb-1.5"
                  >
                    Назва категорії <span className="text-[var(--siena-accent-text)]">*</span>
                  </label>
                  <input
                    ref={nameInputRef}
                    id={nameId}
                    data-testid="category-name-input"
                    type="text"
                    value={values.name}
                    onChange={(e) => {
                      setValues((prev) => ({ ...prev, name: e.target.value }));
                      if (nameError) setNameError(null);
                    }}
                    placeholder="Наприклад: Робота, 3D та монтаж або Кооп-ігри"
                    className={`w-full rounded-lg bg-[var(--siena-surface-inset)] border px-3 py-2.5 text-[13.5px] text-[var(--siena-text)] placeholder:text-[var(--siena-text-placeholder)] focus:outline-none transition-colors ${
                      nameError
                        ? 'border-rose-500/70 focus:border-rose-400'
                        : 'border-[var(--siena-border)] focus:border-[rgba(var(--siena-accent-rgb),0.7)]'
                    }`}
                  />
                  {nameError && (
                    <p
                      data-testid="category-name-error"
                      className="mt-1.5 text-[12px] text-rose-400 light:text-rose-600"
                    >
                      {nameError}
                    </p>
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  <span className="text-[12.5px] font-medium text-[var(--siena-text-secondary)]">
                    Тип за замовчуванням при додаванні
                  </span>
                  <div
                    role="radiogroup"
                    aria-label="Тип за замовчуванням при додаванні"
                    data-testid="category-default-type-group"
                    className="inline-flex p-1 rounded-xl bg-[var(--siena-surface-inset)] border border-[var(--siena-border)] w-full sm:w-fit"
                  >
                    {(
                      [
                        { id: 'app', label: 'Програми', icon: AppWindow },
                        { id: 'game', label: 'Ігри', icon: Gamepad2 },
                      ] as const
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const isSelected = values.defaultItemType === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          data-testid={`category-default-type-${opt.id}`}
                          onClick={() =>
                            setValues((prev) => ({
                              ...prev,
                              defaultItemType: opt.id,
                            }))
                          }
                          className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-[13px] font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] ${
                            isSelected
                              ? 'bg-[rgba(var(--siena-accent-rgb),0.16)] text-[var(--siena-accent-text)] border border-[rgba(var(--siena-accent-rgb),0.45)] shadow-[0_0_12px_rgba(var(--siena-accent-rgb),0.12)]'
                              : 'text-[var(--siena-text-muted)] hover:text-[var(--siena-text-secondary)] border border-transparent'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11.5px] text-[var(--siena-text-muted)] leading-snug">
                    Визначає, що відкриватиметься першим при додаванні нового
                    ярлика всередині цієї категорії. Усередині категорії можна
                    тримати як програми, так і ігри.
                  </p>
                </div>

                {/* Category Shortcut Recorder */}
                <div className="flex flex-col gap-2">
                  <span className="text-[12.5px] font-medium text-[var(--siena-text-secondary)]">
                    Гаряча клавіша швидкого переходу
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid="category-shortcut-record-btn"
                      onClick={() => setIsRecordingShortcut((prev) => !prev)}
                      className={`flex-1 sm:flex-none px-3.5 py-2 rounded-xl border text-[12.5px] font-medium inline-flex items-center justify-center gap-2 transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] ${
                        isRecordingShortcut
                          ? 'bg-[rgba(var(--siena-accent-rgb),0.18)] border-[var(--siena-accent)] text-[var(--siena-accent-text)] animate-pulse'
                          : 'bg-[var(--siena-surface-inset)] hover:bg-[var(--siena-surface-2-hover)] border-[var(--siena-border)] text-[var(--siena-text-secondary)]'
                      }`}
                    >
                      <Keyboard
                        className="w-3.5 h-3.5 text-[var(--siena-accent)] shrink-0"
                        aria-hidden="true"
                      />
                      <span>
                        {isRecordingShortcut
                          ? 'Натисніть комбінацію (Esc — скасувати)...'
                          : values.shortcut
                            ? formatOverlayShortcutLabel(values.shortcut)
                            : 'Призначити клавішу'}
                      </span>
                    </button>
                    {values.shortcut && (
                      <button
                        type="button"
                        data-testid="category-shortcut-clear-btn"
                        onClick={() => {
                          setIsRecordingShortcut(false);
                          setValues((prev) => ({ ...prev, shortcut: null }));
                        }}
                        title="Прибрати гарячу клавішу"
                        aria-label="Прибрати гарячу клавішу"
                        className="p-2 rounded-xl bg-[var(--siena-surface-inset)] hover:bg-rose-500/15 border border-[var(--siena-border)] hover:border-rose-500/35 text-[var(--siena-text-subtle)] hover:text-rose-300 transition-colors"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  {conflictingCategory && (
                    <p className="text-[11.5px] text-amber-400 leading-snug">
                      Ця комбінація вже використовується в категорії «{conflictingCategory.name}».
                    </p>
                  )}
                  <p className="text-[11.5px] text-[var(--siena-text-muted)] leading-snug">
                    Наприклад, Alt + 1..0. Працює як всередині лаунчера, так і глобально в Windows.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-[var(--siena-border)] bg-[var(--siena-surface-footer)] flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-[var(--siena-surface-2)] hover:bg-[var(--siena-surface-2-hover)] border border-[var(--siena-border)] text-[13px] font-medium text-[var(--siena-text-secondary)] transition-colors"
            >
              Скасувати
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              data-testid="category-submit-btn"
              className="px-5 py-2 rounded-lg bg-gradient-to-b from-[var(--siena-accent)] to-[var(--siena-accent-dark)] hover:from-[var(--siena-accent-light)] hover:to-[var(--siena-accent)] disabled:opacity-60 text-[var(--siena-accent-contrast)] text-[13px] font-semibold transition-all"
            >
              {mode === 'edit' ? 'Зберегти зміни' : 'Створити категорію'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

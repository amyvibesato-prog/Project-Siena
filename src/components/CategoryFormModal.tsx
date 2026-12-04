import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  AppWindow,
  FolderKanban,
  Gamepad2,
  ImagePlus,
  Upload,
  X,
} from 'lucide-react';
import type {
  CustomCategory,
  LibraryItemType,
  ToastItem,
} from '../types/bridge';

export interface CategoryFormValues {
  name: string;
  defaultItemType: LibraryItemType;
  coverDataUrl: string | null;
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
    };
  }
  return {
    name: '',
    defaultItemType: 'app',
    coverDataUrl: null,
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
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      data-testid="category-form-modal"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[640px] max-h-[90vh] flex flex-col rounded-2xl bg-[#131720] border border-white/[0.1] shadow-[0_24px_64px_rgba(0,0,0,0.65)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#E5A93C]/[0.12] border border-[#E5A93C]/30 flex items-center justify-center shrink-0">
              <FolderKanban
                className="w-4 h-4 text-[#E5A93C]"
                aria-hidden="true"
              />
            </div>
            <h2
              id={titleId}
              className="text-[17px] font-semibold text-slate-100 truncate"
            >
              {mode === 'edit' ? 'Редагувати категорію' : 'Нова категорія'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити вікно"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#8B94A6] hover:text-slate-100 hover:bg-white/[0.06] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 overflow-y-auto px-6 py-5">
            <div className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-6">
              {/* Left Column: Optional Cover Art */}
              <div className="flex flex-col gap-2.5">
                <span className="text-[12.5px] font-medium text-slate-300">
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
                  className={`relative aspect-[3/4] rounded-xl overflow-hidden bg-[#0B0D12] border transition-all cursor-pointer group ${
                    isDragOver
                      ? 'border-[#E5A93C] ring-2 ring-[#E5A93C]/30'
                      : 'border-white/[0.09] hover:border-[#E5A93C]/60'
                  }`}
                >
                  {values.coverDataUrl ? (
                    <img
                      src={values.coverDataUrl}
                      alt={values.name || 'Обкладинка категорії'}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-[radial-gradient(ellipse_at_50%_24%,rgba(229,169,60,0.18),rgba(11,13,18,0.96)_72%)] flex flex-col items-center justify-center p-4 text-center">
                      <ImagePlus
                        className="w-7 h-7 text-[#E5A93C]/75 mb-2"
                        aria-hidden="true"
                      />
                      <span className="text-[12px] font-medium text-slate-300 leading-snug">
                        Авто-обкладинка
                      </span>
                    </div>
                  )}

                  <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center p-3 text-center">
                    <ImagePlus
                      className="w-5 h-5 text-[#E5A93C] mb-1.5"
                      aria-hidden="true"
                    />
                    <span className="text-[12px] font-medium text-slate-100">
                      Натисніть або перетягніть фото
                    </span>
                    <span className="text-[10.5px] text-[#8B94A6] mt-0.5">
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
                  className="w-full px-3 py-1.5 rounded-lg bg-[#181D27] hover:bg-[#1F2633] border border-white/[0.08] text-[12px] font-medium text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors"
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
                    className="w-full px-3 py-1 rounded-lg bg-transparent hover:bg-white/[0.05] text-[11.5px] text-[#8B94A6] hover:text-slate-200 transition-colors"
                  >
                    Прибрати обкладинку
                  </button>
                )}

                <p className="text-[11px] text-[#8B94A6] leading-snug">
                  Якщо не вибрано — автоматично показується обкладинка
                  останнього запущеного елемента
                </p>

                {coverError && (
                  <p className="text-[11.5px] text-rose-400 leading-snug">
                    {coverError}
                  </p>
                )}
              </div>

              {/* Right Column: Name & Default Item Type */}
              <div className="flex flex-col gap-5">
                <div>
                  <label
                    htmlFor={nameId}
                    className="block text-[12.5px] font-medium text-slate-300 mb-1.5"
                  >
                    Назва категорії <span className="text-[#E5A93C]">*</span>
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
                    className={`w-full rounded-lg bg-[#0B0D12] border px-3 py-2.5 text-[13.5px] text-slate-100 placeholder:text-[#5B6475] focus:outline-none transition-colors ${
                      nameError
                        ? 'border-rose-500/70 focus:border-rose-400'
                        : 'border-white/[0.09] focus:border-[#E5A93C]/70'
                    }`}
                  />
                  {nameError && (
                    <p
                      data-testid="category-name-error"
                      className="mt-1.5 text-[12px] text-rose-400"
                    >
                      {nameError}
                    </p>
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  <span className="text-[12.5px] font-medium text-slate-300">
                    Тип за замовчуванням при додаванні
                  </span>
                  <div
                    role="radiogroup"
                    aria-label="Тип за замовчуванням при додаванні"
                    data-testid="category-default-type-group"
                    className="inline-flex p-1 rounded-xl bg-[#0B0D12] border border-white/[0.08] w-full sm:w-fit"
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
                          className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-[13px] font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C] ${
                            isSelected
                              ? 'bg-[#E5A93C]/[0.16] text-[#F3C264] border border-[#E5A93C]/45 shadow-[0_0_12px_rgba(229,169,60,0.12)]'
                              : 'text-[#8B94A6] hover:text-slate-200 border border-transparent'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11.5px] text-[#8B94A6] leading-snug">
                    Визначає, що відкриватиметься першим при додаванні нового
                    ярлика всередині цієї категорії. Усередині категорії можна
                    тримати як програми, так і ігри.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-white/[0.08] bg-[#0F131B] flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-[#181D27] hover:bg-[#1F2633] border border-white/[0.08] text-[13px] font-medium text-slate-200 transition-colors"
            >
              Скасувати
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              data-testid="category-submit-btn"
              className="px-5 py-2 rounded-lg bg-gradient-to-b from-[#EAB34B] to-[#D4932A] hover:from-[#F0BC58] hover:to-[#DC9B32] disabled:opacity-60 text-[#141008] text-[13px] font-semibold transition-all"
            >
              {mode === 'edit' ? 'Зберегти зміни' : 'Створити категорію'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

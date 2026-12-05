import React, { useEffect, useId, useRef, useState } from 'react';
import {
  FilePlus2,
  FolderDown,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type {
  GameProject,
  ProfileSourceMode,
  SaveProfile,
  VirtualSaveFile,
} from '../types/bridge';
import {
  buildProfileFilePreview,
  computeFolderManifestHash,
  computeSha256Hex,
  FOLDER_MODE_LABEL,
  formatBytes,
  formatFileCount,
  shortHash,
} from '../utils/bridgeEngine';

export interface UploadedSaveMeta {
  fileName: string;
  fileSizeBytes: number;
  fileHash: string;
  mtime: number;
  fileCount?: number;
}

export interface ProfileFormSubmitPayload {
  name: string;
  note?: string;
  sourceMode: ProfileSourceMode;
  uploadedFile: UploadedSaveMeta | null;
}

interface ProfileFormModalProps {
  isOpen: boolean;
  mode: 'create' | 'rename';
  game: GameProject | null;
  existingProfiles: SaveProfile[];
  editingProfile: SaveProfile | null;
  gameFolderFile: VirtualSaveFile | null;
  onClose: () => void;
  onSubmit: (payload: ProfileFormSubmitPayload) => Promise<void>;
}

export const ProfileFormModal: React.FC<ProfileFormModalProps> = ({
  isOpen,
  mode,
  game,
  existingProfiles,
  editingProfile,
  gameFolderFile,
  onClose,
  onSubmit,
}) => {
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [sourceMode, setSourceMode] =
    useState<ProfileSourceMode>('import_game_folder');
  const [uploadedFile, setUploadedFile] = useState<UploadedSaveMeta | null>(
    null
  );
  const [isHashing, setIsHashing] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [sourceError, setSourceError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const titleId = useId();
  const nameId = useId();
  const noteId = useId();

  useEffect(() => {
    if (isOpen) {
      setName(mode === 'rename' && editingProfile ? editingProfile.name : '');
      setNote(
        mode === 'rename' && editingProfile ? editingProfile.note ?? '' : ''
      );
      setSourceMode(gameFolderFile ? 'import_game_folder' : 'empty_slot');
      setUploadedFile(null);
      setIsHashing(false);
      setNameError(null);
      setSourceError(null);
      setIsSubmitting(false);
      window.setTimeout(() => {
        nameInputRef.current?.focus();
        if (mode === 'rename') {
          nameInputRef.current?.select();
        }
      }, 20);
    }
  }, [isOpen, mode, editingProfile, gameFolderFile]);

  if (!isOpen || !game) {
    return null;
  }

  const isFolderMode = game.saveMode === 'folder';

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files ?? []);
    if (selectedFiles.length === 0) {
      return;
    }

    setIsHashing(true);
    setSourceError(null);
    try {
      if (isFolderMode) {
        const manifestEntries = await Promise.all(
          selectedFiles.map(async (file) => {
            const buffer = await file.arrayBuffer();
            const hash = await computeSha256Hex(buffer);
            return {
              name: file.name,
              size: file.size,
              hash,
            };
          })
        );
        const manifestHash = await computeFolderManifestHash(manifestEntries);
        const totalSizeBytes = selectedFiles.reduce(
          (sum, file) => sum + file.size,
          0
        );
        const newestMtime = selectedFiles.reduce(
          (latest, file) => Math.max(latest, file.lastModified || 0),
          0
        );

        setUploadedFile({
          fileName: FOLDER_MODE_LABEL,
          fileSizeBytes: totalSizeBytes,
          fileHash: manifestHash,
          mtime: newestMtime || Date.now(),
          fileCount: selectedFiles.length,
        });
      } else {
        const file = selectedFiles[0];
        const buffer = await file.arrayBuffer();
        const fileHash = await computeSha256Hex(buffer);
        setUploadedFile({
          fileName: file.name,
          fileSizeBytes: file.size,
          fileHash,
          mtime: file.lastModified || Date.now(),
        });
      }
    } catch {
      setSourceError(
        isFolderMode
          ? 'Не вдалося обчислити SHA-256 вибраних файлів'
          : 'Не вдалося обчислити SHA-256 вибраного файлу'
      );
      setUploadedFile(null);
    } finally {
      setIsHashing(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError('Вкажіть назву профілю');
      return;
    }
    if (trimmed.length > 64) {
      setNameError('Назва профілю не повинна перевищувати 64 символи');
      return;
    }

    const duplicate = existingProfiles.some(
      (p) =>
        p.name.trim().toLowerCase() === trimmed.toLowerCase() &&
        (mode === 'create' || p.id !== editingProfile?.id)
    );
    if (duplicate) {
      setNameError('Профіль із такою назвою вже існує для цієї гри');
      return;
    }

    if (mode === 'create') {
      if (sourceMode === 'import_game_folder' && !gameFolderFile) {
        setSourceError(
          isFolderMode
            ? 'У папці сейвів гри зараз немає файлів для імпорту — оберіть інше джерело'
            : 'У папці гри зараз немає файлу для імпорту — оберіть інше джерело'
        );
        return;
      }
      if (sourceMode === 'upload_pc_file' && !uploadedFile) {
        setSourceError(
          isFolderMode
            ? 'Оберіть файли збережень із комп’ютера'
            : 'Оберіть файл збереження з комп’ютера'
        );
        return;
      }
    }

    const trimmedNote = note.trim();

    setIsSubmitting(true);
    try {
      await onSubmit({
        name: trimmed,
        note: trimmedNote || undefined,
        sourceMode,
        uploadedFile,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const filePathPreview = buildProfileFilePreview(
    game.storageRootDir,
    game.slug,
    name,
    game.saveFileName,
    game.saveMode
  );

  const sourceOptions: Array<{
    id: ProfileSourceMode;
    title: string;
    description: string;
    icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
    disabled?: boolean;
  }> = [
    {
      id: 'import_game_folder',
      title: isFolderMode
        ? 'Імпортувати поточну папку сейвів гри'
        : 'Імпортувати поточний файл із папки гри',
      description: gameFolderFile
        ? isFolderMode
          ? `${formatFileCount(gameFolderFile.fileCount ?? 1)} • ${formatBytes(gameFolderFile.fileSizeBytes)} • SHA-256 ${shortHash(gameFolderFile.fileHash)}`
          : `${gameFolderFile.fileName} • ${formatBytes(gameFolderFile.fileSizeBytes)} • SHA-256 ${shortHash(gameFolderFile.fileHash)}`
        : isFolderMode
          ? 'У папці сейвів гри зараз немає файлів збережень'
          : 'У папці гри зараз немає активного файлу збереження',
      icon: FolderDown,
      disabled: !gameFolderFile,
    },
    {
      id: 'upload_pc_file',
      title: isFolderMode ? 'Завантажити файли з ПК' : 'Завантажити файл із ПК',
      description: uploadedFile
        ? isFolderMode
          ? `${formatFileCount(uploadedFile.fileCount ?? 1)} • ${formatBytes(uploadedFile.fileSizeBytes)} • SHA-256 ${shortHash(uploadedFile.fileHash)}`
          : `${uploadedFile.fileName} • ${formatBytes(uploadedFile.fileSizeBytes)} • SHA-256 ${shortHash(uploadedFile.fileHash)}`
        : isFolderMode
          ? 'Оберіть файли збережень — спільний SHA-256 маніфесту обчислиться автоматично'
          : 'Оберіть локальний файл сейву — хеш SHA-256 обчислиться автоматично',
      icon: Upload,
    },
    {
      id: 'empty_slot',
      title: 'Порожній слот (нове проходження)',
      description: isFolderMode
        ? 'Створити чистий профіль (0 файлів) для старту нового проходження'
        : 'Створити чистий профіль без початкового файлу для старту нової гри',
      icon: Sparkles,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[var(--siena-backdrop)] backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-[560px] max-h-[90vh] flex flex-col rounded-2xl bg-[var(--siena-surface)] border border-[var(--siena-border-strong)] shadow-[var(--siena-shadow-modal)] overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--siena-border)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <FilePlus2
              className="w-4 h-4 text-[var(--siena-accent)] shrink-0"
              aria-hidden="true"
            />
            <h2
              id={titleId}
              className="text-[17px] font-semibold text-[var(--siena-text)] truncate"
            >
              {mode === 'rename'
                ? 'Перейменувати профіль'
                : `Новий сейв • ${game.name}`}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити вікно"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--siena-text-muted)] hover:text-[var(--siena-text)] hover:bg-[var(--siena-hover-overlay)] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-5">
            {/* Profile Name */}
            <div>
              <label
                htmlFor={nameId}
                className="block text-[12.5px] font-medium text-[var(--siena-text-secondary)] mb-1.5"
              >
                Назва профілю <span className="text-[var(--siena-accent-text)]">*</span>
              </label>
              <input
                ref={nameInputRef}
                id={nameId}
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (nameError) setNameError(null);
                }}
                placeholder="Наприклад: Co-op з другом або Новий білд"
                className={`w-full rounded-lg bg-[var(--siena-surface-inset)] border px-3.5 py-2.5 text-[13.5px] text-[var(--siena-text)] placeholder:text-[var(--siena-text-placeholder)] focus:outline-none transition-colors ${
                  nameError
                    ? 'border-rose-500/70 focus:border-rose-400'
                    : 'border-[var(--siena-border)] focus:border-[rgba(var(--siena-accent-rgb),0.7)]'
                }`}
              />
              {nameError && (
                <p className="mt-1.5 text-[12px] text-rose-400 light:text-rose-600">{nameError}</p>
              )}

              {/* Live Subfolder File Preview */}
              <div className="mt-2.5 px-3 py-2 rounded-lg bg-[var(--siena-surface-inset-soft)] border border-[var(--siena-border-subtle)] text-[11.5px] text-[var(--siena-text-muted)] flex flex-col gap-0.5">
                <span>Шлях збереження профілю:</span>
                <code
                  data-testid="profile-path-preview"
                  className="font-mono text-[var(--siena-accent-text)] break-all"
                >
                  {filePathPreview}
                </code>
              </div>
            </div>

            {/* Optional Profile Note */}
            <div>
              <label
                htmlFor={noteId}
                className="block text-[12.5px] font-medium text-[var(--siena-text-secondary)] mb-1.5"
              >
                Нотатка (необов&apos;язково)
              </label>
              <input
                id={noteId}
                type="text"
                maxLength={160}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Іритілл, з другом, 65 lvl"
                className="w-full rounded-lg bg-[var(--siena-surface-inset)] border border-[var(--siena-border)] focus:border-[rgba(var(--siena-accent-rgb),0.7)] px-3.5 py-2 text-[13px] text-[var(--siena-text)] placeholder:text-[var(--siena-text-placeholder)] focus:outline-none transition-colors"
              />
            </div>

            {/* Source Mode Cards (create mode only) */}
            {mode === 'create' && (
              <div>
                <span className="block text-[12.5px] font-medium text-[var(--siena-text-secondary)] mb-2">
                  {isFolderMode ? 'Джерело папки збережень' : 'Джерело файлу'}
                </span>

                <div
                  role="radiogroup"
                  aria-label={
                    isFolderMode ? 'Джерело папки збережень' : 'Джерело файлу'
                  }
                  className="flex flex-col gap-2.5"
                >
                  {sourceOptions.map((option) => {
                    const Icon = option.icon;
                    const isSelected = sourceMode === option.id;
                    return (
                      <div
                        key={option.id}
                        className={`rounded-xl border transition-all ${
                          option.disabled
                            ? 'bg-[var(--siena-surface-footer)] border-[var(--siena-border-subtle)] opacity-55'
                            : isSelected
                              ? 'bg-[rgba(var(--siena-accent-rgb),0.09)] border-[var(--siena-accent)] shadow-[0_0_16px_rgba(var(--siena-accent-rgb),0.1)]'
                              : 'bg-[var(--siena-surface-2)] border-[var(--siena-border-subtle)] hover:border-[var(--siena-border-hover)]'
                        }`}
                      >
                        <button
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          disabled={option.disabled}
                          onClick={() => {
                            setSourceMode(option.id);
                            setSourceError(null);
                          }}
                          className="w-full text-left px-4 py-3 flex items-start gap-3 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] rounded-xl"
                        >
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                              isSelected
                                ? 'bg-[rgba(var(--siena-accent-rgb),0.2)] text-[var(--siena-accent)]'
                                : 'bg-[var(--siena-surface-inset)] text-[var(--siena-text-muted)]'
                            }`}
                          >
                            <Icon className="w-4 h-4" aria-hidden={true} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <span className="block text-[13.5px] font-semibold text-[var(--siena-text)] leading-snug">
                              {option.title}
                            </span>
                            <span className="mt-0.5 block text-[12px] text-[var(--siena-text-muted)] leading-snug break-all">
                              {option.description}
                            </span>
                          </div>
                        </button>

                        {option.id === 'upload_pc_file' && isSelected && (
                          <div className="px-4 pb-3 pt-0.5 pl-[56px]">
                            <input
                              ref={fileInputRef}
                              type="file"
                              multiple={isFolderMode}
                              onChange={handleFileChange}
                              data-testid="profile-pc-file-input"
                              tabIndex={-1}
                              aria-hidden="true"
                              className="sr-only"
                            />
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              disabled={isHashing}
                              className="px-3.5 py-1.5 rounded-lg bg-[var(--siena-surface-inset)] hover:bg-[var(--siena-surface-2-hover)] border border-[var(--siena-border-strong)] text-[12px] font-medium text-[var(--siena-text-secondary)] inline-flex items-center gap-2 transition-colors"
                            >
                              <Upload
                                className="w-3.5 h-3.5 text-[var(--siena-accent)]"
                                aria-hidden="true"
                              />
                              <span>
                                {isHashing
                                  ? 'Обчислення SHA-256...'
                                  : uploadedFile
                                    ? isFolderMode
                                      ? 'Обрати інші файли'
                                      : 'Обрати інший файл'
                                    : isFolderMode
                                      ? 'Обрати файли із ПК'
                                      : 'Обрати файл із ПК'}
                              </span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {sourceError && (
                  <p className="mt-2 text-[12px] text-rose-400 light:text-rose-600">{sourceError}</p>
                )}
              </div>
            )}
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
              disabled={isSubmitting || isHashing}
              className="px-5 py-2 rounded-lg bg-gradient-to-b from-[var(--siena-accent)] to-[var(--siena-accent-dark)] hover:from-[var(--siena-accent-light)] hover:to-[var(--siena-accent)] disabled:opacity-60 text-[var(--siena-accent-contrast)] text-[13px] font-semibold transition-all"
            >
              {mode === 'rename' ? 'Зберегти' : 'Створити профіль'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

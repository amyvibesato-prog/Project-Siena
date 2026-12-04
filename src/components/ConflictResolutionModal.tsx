import React, { useEffect, useId, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  FilePlus2,
  RefreshCw,
  X,
} from 'lucide-react';
import type {
  GameProject,
  SaveProfile,
  VirtualSaveFile,
} from '../types/bridge';
import {
  type ConflictResolutionAction,
  formatBytes,
  formatDateTime,
  formatFileCount,
  shortHash,
} from '../utils/bridgeEngine';

interface ConflictResolutionModalProps {
  isOpen: boolean;
  game: GameProject | null;
  gameFolderFile: VirtualSaveFile | null;
  activeProfile: SaveProfile | null;
  targetProfile: SaveProfile | null;
  existingProfiles: SaveProfile[];
  onResolve: (resolution: ConflictResolutionAction) => Promise<void>;
  onCancel: () => void;
}

export const ConflictResolutionModal: React.FC<
  ConflictResolutionModalProps
> = ({
  isOpen,
  game,
  gameFolderFile,
  activeProfile,
  targetProfile,
  existingProfiles,
  onResolve,
  onCancel,
}) => {
  const [newProfileName, setNewProfileName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const titleId = useId();
  const newNameInputId = useId();

  useEffect(() => {
    if (isOpen) {
      setNewProfileName('Знайдений сейв');
      setNameError(null);
      setIsBusy(false);
    }
  }, [isOpen]);

  if (!isOpen || !game || !gameFolderFile || !targetProfile) {
    return null;
  }

  const isFolderMode = game.saveMode === 'folder';

  const handleSaveAsNew = async () => {
    const trimmed = newProfileName.trim();
    if (!trimmed) {
      setNameError('Вкажіть назву для нового профілю');
      return;
    }
    const isDuplicate = existingProfiles.some(
      (p) => p.name.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (isDuplicate) {
      setNameError('Профіль із такою назвою вже існує');
      return;
    }

    setIsBusy(true);
    try {
      await onResolve({ action: 'save_as_new', newProfileName: trimmed });
    } finally {
      setIsBusy(false);
    }
  };

  const handleAction = async (resolution: ConflictResolutionAction) => {
    setIsBusy(true);
    try {
      await onResolve(resolution);
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isBusy) {
          onCancel();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-[540px] max-h-[90vh] flex flex-col rounded-2xl bg-[#131720] border border-[#E5A93C]/35 shadow-[0_24px_64px_rgba(0,0,0,0.75)] overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#E5A93C]/15 border border-[#E5A93C]/30 flex items-center justify-center shrink-0">
              <AlertTriangle
                className="w-4.5 h-4.5 text-[#E5A93C]"
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0">
              <h2
                id={titleId}
                className="text-[16px] font-semibold text-slate-100 leading-tight"
              >
                {isFolderMode
                  ? 'Виявлено невідомий вміст папки збережень'
                  : 'Виявлено невідомий файл збереження'}
              </h2>
              <p className="text-[12px] text-[#8B94A6] truncate">
                {game.name} • Перед запуском «{targetProfile.name}»
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={onCancel}
            aria-label="Закрити вікно конфлікту"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#8B94A6] hover:text-slate-100 hover:bg-white/[0.07] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-4">
          <p className="text-[13px] text-[#9AA3B5] leading-relaxed">
            {isFolderMode
              ? 'Вміст папки сейвів гри не збігається з очікуваним активним профілем. Оберіть, як зберегти поточні файли перед підміною:'
              : 'Файл у папці гри не збігається з очікуваним активним профілем. Оберіть, як зберегти цей файл перед підміною:'}
          </p>

          {/* Detected File Info */}
          <div className="rounded-xl bg-[#0B0D12] border border-white/[0.08] p-3.5 grid grid-cols-3 gap-3 text-[12px]">
            <div className="min-w-0">
              <span className="block text-[#8B94A6] mb-0.5">
                {isFolderMode ? 'Папка / час' : 'Файл / час'}
              </span>
              <span
                data-testid="conflict-file-label"
                className="font-mono text-slate-100 block truncate"
              >
                {isFolderMode
                  ? formatFileCount(gameFolderFile.fileCount ?? 1)
                  : gameFolderFile.fileName}
              </span>
              <span className="font-mono text-[#8B94A6] tabular-nums">
                {formatDateTime(gameFolderFile.mtime)}
              </span>
            </div>
            <div>
              <span className="block text-[#8B94A6] mb-0.5">Розмір</span>
              <span className="font-mono text-slate-100 tabular-nums">
                {formatBytes(gameFolderFile.fileSizeBytes)}
              </span>
            </div>
            <div>
              <span className="block text-[#8B94A6] mb-0.5">SHA-256</span>
              <code className="font-mono text-[#E5A93C]">
                {shortHash(gameFolderFile.fileHash)}
              </code>
            </div>
          </div>

          {/* Action 1: Save as new profile */}
          <div className="rounded-xl bg-[#181D27] border border-white/[0.08] p-4 flex flex-col gap-2.5">
            <div className="flex items-center gap-2 text-[13.5px] font-semibold text-slate-100">
              <FilePlus2
                className="w-4 h-4 text-[#E5A93C] shrink-0"
                aria-hidden="true"
              />
              <span>Зберегти як новий профіль</span>
            </div>
            <p className="text-[12px] text-[#8B94A6]">
              {isFolderMode
                ? `Збереже знайдений вміст папки у новий слот бібліотеки, після чого продовжить запуск «${targetProfile.name}».`
                : `Збереже знайдений файл у новий слот бібліотеки, після чого продовжить запуск «${targetProfile.name}».`}
            </p>
            <div className="flex items-center gap-2">
              <input
                id={newNameInputId}
                type="text"
                value={newProfileName}
                onChange={(e) => {
                  setNewProfileName(e.target.value);
                  if (nameError) setNameError(null);
                }}
                aria-label="Назва нового профілю для конфліктного файлу"
                placeholder="Назва нового профілю"
                className="flex-1 min-w-0 rounded-lg bg-[#0B0D12] border border-white/[0.09] focus:border-[#E5A93C]/70 px-3 py-2 text-[13px] text-slate-100 placeholder:text-[#5B6475] focus:outline-none"
              />
              <button
                type="button"
                disabled={isBusy}
                onClick={handleSaveAsNew}
                className="px-3.5 py-2 rounded-lg bg-gradient-to-b from-[#EAB34B] to-[#D4932A] hover:from-[#F0BC58] hover:to-[#DC9B32] disabled:opacity-60 text-[#141008] text-[12.5px] font-semibold whitespace-nowrap shrink-0 transition-all"
              >
                Зберегти як новий
              </button>
            </div>
            {nameError && (
              <p className="text-[12px] text-rose-400">{nameError}</p>
            )}
          </div>

          {/* Action 2: Update active profile */}
          {activeProfile && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleAction({ action: 'update_active' })}
              className="w-full text-left rounded-xl bg-[#181D27] hover:bg-[#1F2633] border border-white/[0.08] hover:border-white/[0.16] p-4 flex items-start gap-3 transition-colors disabled:opacity-60"
            >
              <RefreshCw
                className="w-4 h-4 text-[#34D399] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <span className="block text-[13.5px] font-semibold text-slate-100">
                  Оновити активний профіль («{activeProfile.name}»)
                </span>
                <span className="mt-0.5 block text-[12px] text-[#8B94A6]">
                  {isFolderMode
                    ? `Замінить збереження у слоті «${activeProfile.name}» поточним вмістом папки гри та продовжить запуск.`
                    : `Замінить файл у слоті «${activeProfile.name}» поточним файлом із папки гри та продовжить запуск.`}
                </span>
              </div>
            </button>
          )}

          {/* Action 3: Backup and override */}
          <button
            type="button"
            disabled={isBusy}
            onClick={() => handleAction({ action: 'backup_and_override' })}
            className="w-full text-left rounded-xl bg-rose-500/[0.07] hover:bg-rose-500/[0.13] border border-rose-500/25 p-4 flex items-start gap-3 transition-colors disabled:opacity-60"
          >
            <Archive
              className="w-4 h-4 text-rose-300 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <span className="block text-[13.5px] font-semibold text-rose-200">
                Бекап і перезаписати
              </span>
              <span className="mt-0.5 block text-[12px] text-rose-200/75">
                {isFolderMode
                  ? `Збереже невідомий вміст папки у _backups/ та підмінить його профілем «${targetProfile.name}».`
                  : `Збереже невідомий файл у _backups/ та підмінить його профілем «${targetProfile.name}».`}
              </span>
            </div>
          </button>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-white/[0.08] bg-[#0F131B] flex items-center justify-end shrink-0">
          <button
            type="button"
            disabled={isBusy}
            onClick={onCancel}
            className="px-4 py-2 rounded-lg bg-[#181D27] hover:bg-[#1F2633] border border-white/[0.08] text-[13px] font-medium text-slate-200 transition-colors"
          >
            Скасувати запуск
          </button>
        </div>
      </div>
    </div>
  );
};

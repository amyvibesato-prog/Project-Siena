import React, { useEffect, useId, useState } from 'react';
import {
  AppWindow,
  ArrowDownToLine,
  CheckCircle2,
  Database,
  FlaskConical,
  FolderCog,
  FolderOpen,
  Gamepad2,
  Home,
  Info,
  Keyboard,
  LayoutGrid,
  Loader2,
  RefreshCw,
  Save,
  Shield,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { dialogAdapter } from '../storage/DialogAdapter';
import type {
  AppSettings,
  BackupLimitOption,
  StartupViewOption,
  ToastItem,
} from '../types/bridge';
import type { UpdaterState } from '../types/updater';
import {
  ALLOWED_BACKUP_LIMITS,
  validateSettingsPath,
} from '../utils/settings';

interface SettingsViewProps {
  settings: AppSettings;
  updaterState: UpdaterState;
  isDemoActionBusy?: boolean;
  onSaveSettings: (nextSettings: AppSettings) => Promise<void>;
  onToggleDevMode: (enabled: boolean) => Promise<void>;
  onSeedDemoProjects: () => Promise<void>;
  onClearDemoProjects: () => Promise<void>;
  onCheckForUpdates: () => Promise<void>;
  onDownloadUpdate: () => Promise<void>;
  onInstallUpdate: () => Promise<void>;
  onToast?: (message: string, tone?: ToastItem['tone']) => void;
}

const KEYBOARD_SHORTCUT_ROWS: Array<{ label: string; keys: string }> = [
  { label: 'Пошук у бібліотеці ігор або програм', keys: 'Ctrl + F' },
  { label: 'Додати нову гру або програму', keys: 'Ctrl + N' },
  { label: 'Запустити обрану гру або програму', keys: 'Ctrl + Enter' },
  { label: 'Вибір розділу на Головній (1–2) або профілю сейву (1–9)', keys: '1 – 9' },
  { label: 'Закрити вікно / згорнути меню / очистити пошук', keys: 'Esc' },
];

const STARTUP_VIEW_OPTIONS: Array<{
  value: StartupViewOption;
  label: string;
  Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}> = [
  { value: 'hub', label: 'Головна', Icon: Home },
  { value: 'library', label: 'Ігри', Icon: Gamepad2 },
  { value: 'apps', label: 'Програми', Icon: AppWindow },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  updaterState,
  isDemoActionBusy = false,
  onSaveSettings,
  onToggleDevMode,
  onSeedDemoProjects,
  onClearDemoProjects,
  onCheckForUpdates,
  onDownloadUpdate,
  onInstallUpdate,
  onToast,
}) => {
  const [storageRootDir, setStorageRootDir] = useState(
    settings.defaultStorageRootDir
  );
  const [maxBackups, setMaxBackups] = useState<BackupLimitOption>(
    settings.maxBackupsPerGame
  );
  const [startupView, setStartupView] = useState<StartupViewOption>(
    settings.startupView
  );
  const [pathError, setPathError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const storageInputId = useId();
  const backupGroupId = useId();
  const startupViewGroupId = useId();

  useEffect(() => {
    setStorageRootDir(settings.defaultStorageRootDir);
    setMaxBackups(settings.maxBackupsPerGame);
    setStartupView(settings.startupView);
  }, [settings]);

  const handleBrowseDefaultStorage = async () => {
    const pickedFolder = await dialogAdapter.pickFolder(storageRootDir);
    if (pickedFolder) {
      setStorageRootDir(pickedFolder);
      if (pathError) {
        setPathError(null);
      }
      return;
    }
    if (!dialogAdapter.isNative) {
      onToast?.(
        'Нативний вибір папки доступний у Windows-версії (.exe)',
        'info'
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const error = validateSettingsPath(storageRootDir);
    if (error) {
      setPathError(error);
      return;
    }

    setIsSaving(true);
    try {
      await onSaveSettings({
        defaultStorageRootDir: storageRootDir.trim(),
        maxBackupsPerGame: maxBackups,
        librarySort: settings.librarySort,
        startupView,
        devModeEnabled: settings.devModeEnabled,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const downloadPercent = Math.max(
    0,
    Math.min(100, Math.round(updaterState.progress ?? 0))
  );

  const getUpdaterStatusText = (): string => {
    switch (updaterState.status) {
      case 'unsupported':
        return 'Веб-режим перегляду';
      case 'checking':
        return 'Перевірка нових релізів на GitHub...';
      case 'available':
        return updaterState.availableVersion
          ? `Знайдено нову версію v${updaterState.availableVersion}`
          : 'Доступна нова версія програми';
      case 'not-available':
        return 'У вас встановлена найновіша версія';
      case 'downloading':
        return `Завантаження оновлення (${downloadPercent}%)...`;
      case 'downloaded':
        return updaterState.availableVersion
          ? `Оновлення v${updaterState.availableVersion} готове до встановлення`
          : 'Оновлення завантажено та готове до встановлення';
      case 'error':
        return 'Не вдалося перевірити оновлення';
      case 'idle':
      default:
        return 'Перевірте наявність нових релізів через GitHub Releases';
    }
  };

  return (
    <section
      aria-label="Налаштування"
      className="flex-1 min-h-0 overflow-y-auto bg-[#0B0D12] px-8 pt-7 pb-24"
    >
      <div className="max-w-2xl mx-auto flex flex-col gap-6">
        <header>
          <h1 className="text-[22px] font-bold tracking-tight text-slate-100">
            Налаштування
          </h1>
          <p className="mt-1.5 text-[13.5px] text-[#8B94A6]">
            Базові параметри сховища профілів, резервного копіювання та оновлень.
          </p>
        </header>

        {/* Main Settings Form */}
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl bg-[#131720] border border-white/[0.08] p-6 flex flex-col gap-6"
        >
          {/* Default Storage Root */}
          <div>
            <label
              htmlFor={storageInputId}
              className="flex items-center gap-2 text-[13.5px] font-medium text-slate-100 mb-1.5"
            >
              <FolderCog className="w-4 h-4 text-[#E5A93C]" aria-hidden="true" />
              <span>Базова папка-сховище за замовчуванням</span>
            </label>
            <p className="text-[12.5px] text-[#8B94A6] mb-3">
              Автоматично підставляється у поле сховища під час додавання нової гри.
            </p>
            <div className="flex items-center gap-2.5">
              <input
                id={storageInputId}
                type="text"
                value={storageRootDir}
                onChange={(e) => {
                  setStorageRootDir(e.target.value);
                  if (pathError) {
                    setPathError(null);
                  }
                }}
                placeholder="D:\Games\ProjectSiena"
                className={`flex-1 min-w-0 rounded-xl bg-[#0B0D12] border px-3.5 py-2.5 text-[13px] font-mono text-slate-100 placeholder:text-[#5B6475] focus:outline-none transition-colors ${
                  pathError
                    ? 'border-rose-500/70 focus:border-rose-400'
                    : 'border-white/[0.09] focus:border-[#E5A93C]/70'
                }`}
              />
              <button
                type="button"
                data-testid="settings-browse-storage-btn"
                onClick={() => void handleBrowseDefaultStorage()}
                className="px-3.5 py-2.5 rounded-xl bg-[#181D27] hover:bg-[#1F2633] border border-white/[0.09] text-[12.5px] font-medium text-slate-200 inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C]"
              >
                <FolderOpen
                  className="w-4 h-4 text-[#E5A93C] shrink-0"
                  aria-hidden="true"
                />
                <span>Огляд</span>
              </button>
            </div>
            {pathError && (
              <p className="mt-1.5 text-[12px] text-rose-400">{pathError}</p>
            )}
          </div>

          <div className="h-px bg-white/[0.06]" aria-hidden="true" />

          {/* Backup Count Segmented Selector */}
          <div>
            <div
              id={backupGroupId}
              className="flex items-center gap-2 text-[13.5px] font-medium text-slate-100 mb-1.5"
            >
              <Shield className="w-4 h-4 text-[#E5A93C]" aria-hidden="true" />
              <span>Кількість страхувальних бекапів на гру</span>
            </div>
            <p className="text-[12.5px] text-[#8B94A6] mb-3">
              Максимальна кількість останніх автоматичних копій у папці гри.
            </p>

            <div
              role="radiogroup"
              aria-labelledby={backupGroupId}
              className="inline-flex items-center p-1 rounded-full bg-[#0B0D12] border border-white/[0.08] gap-1"
            >
              {ALLOWED_BACKUP_LIMITS.map((count) => {
                const isSelected = maxBackups === count;
                return (
                  <button
                    key={count}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => setMaxBackups(count)}
                    className={`min-w-[58px] px-4 py-1.5 rounded-full text-[13px] font-semibold tabular-nums transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C] ${
                      isSelected
                        ? 'bg-[#E5A93C]/[0.18] text-[#F3C264] border border-[#E5A93C]/50 shadow-[0_0_12px_rgba(229,169,60,0.12)]'
                        : 'text-[#8B94A6] border border-transparent hover:text-slate-100 hover:bg-white/[0.05]'
                    }`}
                  >
                    {count}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="h-px bg-white/[0.06]" aria-hidden="true" />

          {/* Startup View Selector */}
          <div>
            <div
              id={startupViewGroupId}
              className="flex items-center gap-2 text-[13.5px] font-medium text-slate-100 mb-1.5"
            >
              <LayoutGrid
                className="w-4 h-4 text-[#E5A93C]"
                aria-hidden="true"
              />
              <span>Стартовий екран при запуску</span>
            </div>
            <p className="text-[12.5px] text-[#8B94A6] mb-3">
              Оберіть, яке вікно відкриватиметься автоматично під час запуску
              додатку.
            </p>

            <div
              role="radiogroup"
              aria-labelledby={startupViewGroupId}
              data-testid="startup-view-group"
              className="inline-flex flex-wrap items-center p-1 rounded-full bg-[#0B0D12] border border-white/[0.08] gap-1"
            >
              {STARTUP_VIEW_OPTIONS.map(({ value, label, Icon }) => {
                const isSelected = startupView === value;
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    data-testid={`startup-view-${value}`}
                    onClick={() => setStartupView(value)}
                    className={`px-4 py-1.5 rounded-full text-[13px] font-medium inline-flex items-center gap-1.5 transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C] ${
                      isSelected
                        ? 'bg-[#E5A93C]/[0.18] text-[#F3C264] border border-[#E5A93C]/50 shadow-[0_0_12px_rgba(229,169,60,0.12)]'
                        : 'text-[#8B94A6] border border-transparent hover:text-slate-100 hover:bg-white/[0.05]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-1 flex items-center justify-end">
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-b from-[#EAB34B] to-[#D4932A] hover:from-[#F0BC58] hover:to-[#DC9B32] disabled:opacity-60 text-[#141008] text-[13px] font-semibold inline-flex items-center gap-2 shadow-[0_6px_20px_rgba(229,169,60,0.18)] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F3C264]"
            >
              <Save className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Зберегти налаштування</span>
            </button>
          </div>
        </form>

        {/* Keyboard Shortcuts Reference */}
        <div className="rounded-2xl bg-[#131720] border border-white/[0.08] p-5">
          <div className="flex items-center justify-between gap-2 mb-3.5">
            <div className="flex items-center gap-2 text-[13.5px] font-medium text-slate-100">
              <Keyboard className="w-4 h-4 text-[#E5A93C]" aria-hidden="true" />
              <span>Гарячі клавіші</span>
            </div>
            <span className="text-[11.5px] text-[#8B94A6]">
              Працюють на EN / UA розкладках
            </span>
          </div>

          <div className="divide-y divide-white/[0.06] text-[13px]">
            {KEYBOARD_SHORTCUT_ROWS.map((row) => (
              <div
                key={row.keys}
                className="py-2.5 first:pt-1 last:pb-0.5 flex items-center justify-between gap-4"
              >
                <span className="text-[#9AA3B5]">{row.label}</span>
                <kbd className="px-2.5 py-1 rounded-lg bg-[#0B0D12] border border-white/[0.1] font-mono text-[11.5px] text-slate-200 whitespace-nowrap shrink-0">
                  {row.keys}
                </kbd>
              </div>
            ))}
          </div>
        </div>

        {/* Auto-Updater Section */}
        <div
          data-testid="updater-card"
          className="rounded-2xl bg-[#131720] border border-white/[0.08] p-5 flex flex-col gap-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-[13.5px] font-medium text-slate-100">
              <Sparkles className="w-4 h-4 text-[#E5A93C]" aria-hidden="true" />
              <span>Оновлення програми</span>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-[#0B0D12] border border-white/[0.08] text-[11.5px] font-mono text-[#CBD5E1] tabular-nums">
              {updaterState.currentVersion}v
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-[13px] text-slate-200">
                {getUpdaterStatusText()}
              </p>
              {updaterState.status === 'error' && updaterState.error && (
                <p className="mt-1 text-[12px] text-rose-400">
                  {updaterState.error}
                </p>
              )}
            </div>

            {(updaterState.status === 'idle' ||
              updaterState.status === 'not-available' ||
              updaterState.status === 'error') && (
              <button
                type="button"
                onClick={() => void onCheckForUpdates()}
                className="px-4 py-2 rounded-xl bg-[#181D27] hover:bg-[#1F2633] border border-white/[0.1] text-[12.5px] font-medium text-slate-100 inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C]"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#E5A93C]" aria-hidden="true" />
                <span>Перевірити оновлення</span>
              </button>
            )}

            {updaterState.status === 'checking' && (
              <button
                type="button"
                disabled
                className="px-4 py-2 rounded-xl bg-[#181D27] border border-white/[0.08] text-[12.5px] font-medium text-[#8B94A6] inline-flex items-center gap-2 opacity-80 cursor-not-allowed whitespace-nowrap shrink-0"
              >
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E5A93C]" aria-hidden="true" />
                <span>Перевірка оновлень...</span>
              </button>
            )}

            {updaterState.status === 'available' && (
              <button
                type="button"
                onClick={() => void onDownloadUpdate()}
                className="px-4 py-2 rounded-xl bg-gradient-to-b from-[#EAB34B] to-[#D4932A] hover:from-[#F0BC58] hover:to-[#DC9B32] text-[#141008] text-[12.5px] font-semibold inline-flex items-center gap-2 transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F3C264]"
              >
                <ArrowDownToLine className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {updaterState.availableVersion
                    ? `Завантажити v${updaterState.availableVersion}`
                    : 'Завантажити оновлення'}
                </span>
              </button>
            )}

            {updaterState.status === 'downloaded' && (
              <button
                type="button"
                onClick={() => void onInstallUpdate()}
                className="px-4 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-200 text-[12.5px] font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                <span>Встановити та перезапустити</span>
              </button>
            )}
          </div>

          {updaterState.status === 'downloading' && (
            <div className="flex flex-col gap-1.5">
              <div
                role="progressbar"
                aria-valuenow={downloadPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Прогрес завантаження оновлення"
                className="h-2 w-full rounded-full bg-[#0B0D12] border border-white/[0.06] overflow-hidden"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#D4932A] to-[#F3C264] transition-all duration-300"
                  style={{ width: `${downloadPercent}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11.5px] text-[#8B94A6] font-mono tabular-nums">
                <span>GitHub Releases</span>
                <span className="text-[#F3C264]">{downloadPercent}%</span>
              </div>
            </div>
          )}

          {updaterState.status === 'unsupported' && (
            <div className="rounded-xl bg-[#0B0D12]/80 border border-white/[0.06] px-3.5 py-2.5 flex items-start gap-2.5 text-[12.5px] text-[#8B94A6]">
              <Info
                className="w-4 h-4 text-[#E5A93C] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                Автооновлення через GitHub Releases доступне у встановленій
                Windows-версії (.exe)
              </span>
            </div>
          )}
        </div>

        {/* Testing Mode Card */}
        <div
          data-testid="testing-mode-card"
          className="rounded-2xl bg-[#131720] border border-white/[0.08] p-5 flex flex-col gap-4"
        >
          <div className="flex items-center gap-2 text-[13.5px] font-medium text-slate-100">
            <FlaskConical
              className="w-4 h-4 text-[#E5A93C]"
              aria-hidden="true"
            />
            <span>Режим тестування</span>
          </div>

          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="text-[13px] font-medium text-slate-200">
                Увімкнути тестові функції
              </div>
              <p className="mt-1 text-[12px] text-[#8B94A6] leading-relaxed">
                Показує Web-симулятор папки гри та дозволяє завантажити
                демонстраційні проєкти для перевірки
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={settings.devModeEnabled}
              aria-label="Увімкнути тестові функції"
              data-testid="dev-mode-toggle"
              onClick={() => void onToggleDevMode(!settings.devModeEnabled)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C] ${
                settings.devModeEnabled
                  ? 'bg-[#E5A93C]/25 border-[#E5A93C]/70'
                  : 'bg-[#0B0D12] border-white/[0.12]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full transition-transform duration-200 ${
                  settings.devModeEnabled
                    ? 'translate-x-5.5 bg-[#E5A93C]'
                    : 'translate-x-1 bg-[#64748B]'
                }`}
              />
            </button>
          </div>

          {settings.devModeEnabled && (
            <div className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={isDemoActionBusy}
                data-testid="seed-demo-projects-btn"
                onClick={() => void onSeedDemoProjects()}
                className="px-3.5 py-2 rounded-xl bg-[#181D27] hover:bg-[#1F2633] disabled:opacity-60 border border-white/[0.1] text-[12.5px] font-medium text-slate-100 inline-flex items-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C]"
              >
                {isDemoActionBusy ? (
                  <Loader2
                    className="w-3.5 h-3.5 animate-spin text-[#E5A93C]"
                    aria-hidden="true"
                  />
                ) : (
                  <Database
                    className="w-3.5 h-3.5 text-[#E5A93C]"
                    aria-hidden="true"
                  />
                )}
                <span>Додати тестові проєкти</span>
              </button>

              <button
                type="button"
                disabled={isDemoActionBusy}
                data-testid="clear-demo-projects-btn"
                onClick={() => void onClearDemoProjects()}
                className="px-3.5 py-2 rounded-xl bg-rose-500/[0.09] hover:bg-rose-500/[0.16] disabled:opacity-60 border border-rose-500/25 text-[12.5px] font-medium text-rose-200 inline-flex items-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-400"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-300" aria-hidden="true" />
                <span>Очистити тестові проєкти</span>
              </button>
            </div>
          )}
        </div>

        {/* About App Footer */}
        <footer className="px-1 flex items-center justify-between text-[12px] text-[#8B94A6]">
          <span>Про додаток</span>
          <span className="font-medium text-slate-300 tabular-nums">
            Project Siena • {updaterState.currentVersion}v
          </span>
        </footer>
      </div>
    </section>
  );
};

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  FileSearch,
  FolderKanban,
  FolderOpen,
  ImagePlus,
  Info,
  Loader2,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { appIconLookupAdapter } from '../storage/AppIconLookupAdapter';
import { coverLookupAdapter } from '../storage/CoverLookupAdapter';
import { dialogAdapter } from '../storage/DialogAdapter';
import type {
  CustomCategory,
  GameFormValues,
  GameProject,
  LibraryItemType,
  SaveMode,
  ToastItem,
} from '../types/bridge';
import type { CoverCandidate } from '../types/covers';
import {
  extractAppSearchTerms,
  matchKnownAppIcon,
} from '../utils/appIcons';
import { generateFallbackCover } from '../utils/defaultCovers';
import {
  extractGameNameFromLaunchTarget,
  isSupportedShortcutFile,
  resolveDesktopFilePath,
} from '../utils/launchTarget';
import { buildProfileStoragePreview } from '../utils/slug';
import { type GameFormErrors, validateGameForm } from '../utils/syncStatus';

export interface GameFormPrefillDraft {
  launchTarget: string;
  name: string;
  saveBridgeEnabled: boolean;
  autoLookupCover?: boolean;
  categoryId?: string | null;
  extractedIconDataUrl?: string | null;
}

interface GameFormModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  itemType?: LibraryItemType;
  initialGame: GameProject | null;
  prefillDraft?: GameFormPrefillDraft | null;
  categories?: CustomCategory[];
  existingProjects?: GameProject[];
  defaultCategoryId?: string | null;
  defaultStorageRootDir?: string;
  onClose: () => void;
  onSubmit: (values: GameFormValues) => Promise<void>;
  onRequestDelete?: () => void;
  onToast?: (message: string, tone?: ToastItem['tone']) => void;
}

const DEFAULT_STORAGE_ROOT = 'D:\\Games\\ProjectSiena';
const MAX_COVER_BYTES = 4 * 1024 * 1024;

function buildInitialValues(
  game: GameProject | null,
  itemType: LibraryItemType,
  defaultStorageRootDir: string,
  prefillDraft?: GameFormPrefillDraft | null,
  defaultCategoryId?: string | null
): GameFormValues {
  if (!game) {
    const isApp = itemType === 'app';
    return {
      name: prefillDraft?.name ?? '',
      itemType,
      categoryId: prefillDraft?.categoryId ?? defaultCategoryId ?? null,
      coverDataUrl: prefillDraft?.extractedIconDataUrl ?? null,
      iconDataUrl: prefillDraft?.extractedIconDataUrl ?? null,
      gameSaveDir: '',
      saveFileName: '',
      storageRootDir: defaultStorageRootDir || DEFAULT_STORAGE_ROOT,
      launchTarget: prefillDraft?.launchTarget ?? '',
      saveBridgeEnabled: isApp ? false : (prefillDraft?.saveBridgeEnabled ?? true),
      saveMode: 'file',
    };
  }

  const effectiveType: LibraryItemType = game.itemType === 'app' ? 'app' : 'game';
  return {
    name: game.name,
    itemType: effectiveType,
    categoryId: game.categoryId ?? null,
    coverDataUrl: game.coverDataUrl,
    iconDataUrl: game.iconDataUrl ?? null,
    gameSaveDir: effectiveType === 'app' ? '' : game.gameSaveDir,
    saveFileName: effectiveType === 'app' ? '' : game.saveFileName,
    storageRootDir:
      game.storageRootDir || defaultStorageRootDir || DEFAULT_STORAGE_ROOT,
    launchTarget: game.launchTarget,
    saveBridgeEnabled:
      effectiveType === 'app' ? false : (game.saveBridgeEnabled ?? true),
    saveMode:
      effectiveType === 'app'
        ? 'file'
        : game.saveMode === 'folder'
          ? 'folder'
          : 'file',
  };
}

export const GameFormModal: React.FC<GameFormModalProps> = ({
  isOpen,
  mode,
  itemType = 'game',
  initialGame,
  prefillDraft = null,
  categories = [],
  existingProjects = [],
  defaultCategoryId = null,
  defaultStorageRootDir = DEFAULT_STORAGE_ROOT,
  onClose,
  onSubmit,
  onRequestDelete,
  onToast,
}) => {
  const effectiveItemType: LibraryItemType =
    mode === 'edit' && initialGame
      ? initialGame.itemType === 'app'
        ? 'app'
        : 'game'
      : itemType;
  const isAppMode = effectiveItemType === 'app';

  const [values, setValues] = useState<GameFormValues>(() =>
    buildInitialValues(
      mode === 'edit' ? initialGame : null,
      effectiveItemType,
      defaultStorageRootDir,
      mode === 'create' ? prefillDraft : null,
      defaultCategoryId
    )
  );
  const [errors, setErrors] = useState<GameFormErrors>({});
  const [coverError, setCoverError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [coverCandidates, setCoverCandidates] = useState<CoverCandidate[]>([]);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(
    null
  );
  const [isSearchingCovers, setIsSearchingCovers] = useState(false);
  const [coverLookupEmpty, setCoverLookupEmpty] = useState(false);
  const [isExtractingIcon, setIsExtractingIcon] = useState(false);
  const [showIconSearch, setShowIconSearch] = useState(false);
  const [iconSearchQuery, setIconSearchQuery] = useState('');
  const [iconSearchResults, setIconSearchResults] = useState<CoverCandidate[]>([]);
  const [isSearchingWebIcons, setIsSearchingWebIcons] = useState(false);
  const [pickFromProjectTarget, setPickFromProjectTarget] = useState<
    'cover' | 'icon' | null
  >(null);
  const iconFileInputRef = useRef<HTMLInputElement | null>(null);
  const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState(false);
  const [isShortcutDragOver, setIsShortcutDragOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const categoryDropdownRef = useRef<HTMLDivElement | null>(null);
  const shortcutDragDepthRef = useRef(0);
  const searchRequestSeqRef = useRef(0);
  const userEditedCoverRef = useRef(false);
  const lastAutoSearchedKeyRef = useRef('');
  const extractedFileCandidateRef = useRef<CoverCandidate | null>(null);
  const titleId = useId();
  const nameId = useId();
  const saveDirId = useId();
  const saveFileId = useId();
  const storageRootId = useId();
  const launchTargetId = useId();
  const bridgeToggleId = useId();
  const categoryIdFieldId = useId();

  const runCoverSearch = useCallback(async (query: string) => {
    const cleanQuery = query.trim();
    if (!cleanQuery) {
      return;
    }

    const reqId = ++searchRequestSeqRef.current;
    setIsSearchingCovers(true);
    setCoverLookupEmpty(false);
    setCoverError(null);
    try {
      const results = await coverLookupAdapter.searchCovers(cleanQuery);
      if (reqId !== searchRequestSeqRef.current) return;
      const embedded = extractedFileCandidateRef.current;
      const merged = embedded
        ? [embedded, ...results.filter((item) => item.id !== embedded.id)]
        : results;
      setCoverCandidates(merged);
      setCoverLookupEmpty(merged.length === 0);
    } catch {
      if (reqId !== searchRequestSeqRef.current) return;
      const embedded = extractedFileCandidateRef.current;
      setCoverCandidates(embedded ? [embedded] : []);
      setCoverError('Не вдалося знайти обкладинки');
    } finally {
      if (reqId === searchRequestSeqRef.current) {
        setIsSearchingCovers(false);
      }
    }
  }, []);

  const runAppIconSearch = useCallback(
    async (
      launchTarget: string,
      appName: string,
      options?: { autoApplyFirst?: boolean }
    ) => {
      const cleanName = appName.trim();
      const cleanTarget = launchTarget.trim();
      if (!cleanName && !cleanTarget) {
        return;
      }

      lastAutoSearchedKeyRef.current = `${cleanTarget}|${cleanName}`;
      const reqId = ++searchRequestSeqRef.current;
      setIsSearchingCovers(true);
      setCoverLookupEmpty(false);
      setCoverError(null);
      try {
        const results = await appIconLookupAdapter.searchAppIcons(
          cleanName,
          cleanTarget
        );
        if (reqId !== searchRequestSeqRef.current) return;
        const embedded = extractedFileCandidateRef.current;
        const merged =
          embedded && !results.some((item) => item.id === embedded.id)
            ? [embedded, ...results].slice(0, 4)
            : results;
        setCoverCandidates(merged);
        setCoverLookupEmpty(merged.length === 0);

        if (
          options?.autoApplyFirst &&
          merged.length > 0 &&
          !userEditedCoverRef.current
        ) {
          const first = merged[0];
          const dataUrl =
            await appIconLookupAdapter.resolveAppIconDataUrl(first);
          if (reqId !== searchRequestSeqRef.current) return;
          if (dataUrl && !userEditedCoverRef.current) {
            setSelectedCandidateId(first.id);
            setValues((prev) =>
              prev.coverDataUrl && userEditedCoverRef.current
                ? prev
                : { ...prev, coverDataUrl: dataUrl }
            );
          }
        }
      } catch {
        if (reqId !== searchRequestSeqRef.current) return;
        const embedded = extractedFileCandidateRef.current;
        setCoverCandidates(embedded ? [embedded] : []);
        setCoverError('Не вдалося знайти іконку програми');
      } finally {
        if (reqId === searchRequestSeqRef.current) {
          setIsSearchingCovers(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    if (isOpen) {
      const activeDraft = mode === 'create' ? prefillDraft : null;
      userEditedCoverRef.current = false;
      lastAutoSearchedKeyRef.current = '';
      extractedFileCandidateRef.current = activeDraft?.extractedIconDataUrl
        ? {
            id: 'file-embedded-icon',
            title: 'Іконка з файлу',
            thumbnailDataUrl: activeDraft.extractedIconDataUrl,
          }
        : null;
      setValues(
        buildInitialValues(
          mode === 'edit' ? initialGame : null,
          effectiveItemType,
          defaultStorageRootDir,
          activeDraft,
          defaultCategoryId
        )
      );
      setErrors({});
      setCoverError(null);
      setIsSubmitting(false);
      setIsDragOver(false);
      setIsShortcutDragOver(false);
      shortcutDragDepthRef.current = 0;
      setCoverCandidates(
        extractedFileCandidateRef.current
          ? [extractedFileCandidateRef.current]
          : []
      );
      setSelectedCandidateId(extractedFileCandidateRef.current?.id ?? null);
      setIsSearchingCovers(false);
      setCoverLookupEmpty(false);
      setIsCategoryDropdownOpen(false);

      if (activeDraft?.extractedIconDataUrl) {
        if (isAppMode) {
          lastAutoSearchedKeyRef.current = `${activeDraft.launchTarget.trim()}|${activeDraft.name.trim()}`;
          void runAppIconSearch(activeDraft.launchTarget, activeDraft.name, {
            autoApplyFirst: false,
          });
        } else if (activeDraft.autoLookupCover && activeDraft.name.trim()) {
          void runCoverSearch(activeDraft.name);
        }
      } else if (isAppMode) {
        if (
          activeDraft &&
          (activeDraft.autoLookupCover ||
            activeDraft.launchTarget.trim() ||
            activeDraft.name.trim())
        ) {
          void runAppIconSearch(activeDraft.launchTarget, activeDraft.name, {
            autoApplyFirst: true,
          });
        } else if (
          mode === 'edit' &&
          initialGame &&
          !initialGame.coverDataUrl &&
          (initialGame.launchTarget.trim() || initialGame.name.trim())
        ) {
          void runAppIconSearch(initialGame.launchTarget, initialGame.name, {
            autoApplyFirst: true,
          });
        }
      } else if (
        activeDraft?.autoLookupCover &&
        activeDraft.name.trim()
      ) {
        void runCoverSearch(activeDraft.name);
      }

      setTimeout(() => {
        nameInputRef.current?.focus();
      }, 20);
    }
  }, [
    isOpen,
    mode,
    effectiveItemType,
    isAppMode,
    initialGame,
    prefillDraft,
    defaultCategoryId,
    defaultStorageRootDir,
    runCoverSearch,
    runAppIconSearch,
  ]);

  // Debounced auto-icon lookup when user types program name in create mode
  useEffect(() => {
    if (
      !isOpen ||
      !isAppMode ||
      mode !== 'create' ||
      userEditedCoverRef.current ||
      values.coverDataUrl
    ) {
      return;
    }
    const cleanName = values.name.trim();
    if (cleanName.length < 2) {
      return;
    }
    const searchKey = `${values.launchTarget.trim()}|${cleanName}`;
    if (searchKey === lastAutoSearchedKeyRef.current) {
      return;
    }
    const timer = window.setTimeout(() => {
      if (
        !userEditedCoverRef.current &&
        searchKey !== lastAutoSearchedKeyRef.current
      ) {
        void runAppIconSearch(values.launchTarget, cleanName, {
          autoApplyFirst: true,
        });
      }
    }, 550);
    return () => window.clearTimeout(timer);
  }, [
    isOpen,
    isAppMode,
    mode,
    values.name,
    values.launchTarget,
    values.coverDataUrl,
    runAppIconSearch,
  ]);

  const updateField = useCallback(
    <K extends keyof GameFormValues>(field: K, value: GameFormValues[K]) => {
      setValues((prev) => ({ ...prev, [field]: value }));
      setErrors((prev) => {
        if (!prev[field]) return prev;
        const next = { ...prev };
        delete next[field];
        return next;
      });
    },
    []
  );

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
          userEditedCoverRef.current = true;
          setCoverError(null);
          setSelectedCandidateId(null);
          updateField('coverDataUrl', reader.result);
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
    [onToast, updateField]
  );

  // Support Ctrl+V clipboard image paste while modal is open
  useEffect(() => {
    if (!isOpen) return;

    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;

      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        if (item.type.startsWith('image/')) {
          const imageFile = item.getAsFile();
          if (imageFile) {
            e.preventDefault();
            loadImageFileAsCover(imageFile, 'paste');
            return;
          }
        }
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [isOpen, loadImageFileAsCover]);

  useEffect(() => {
    if (!isCategoryDropdownOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (
        categoryDropdownRef.current &&
        !categoryDropdownRef.current.contains(e.target as Node)
      ) {
        setIsCategoryDropdownOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [isCategoryDropdownOpen]);



  if (!isOpen) {
    return null;
  }

  const handleCoverUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      return;
    }
    loadImageFileAsCover(file, 'upload');
    e.target.value = '';
  };

  const handleCoverDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    setIsShortcutDragOver(false);
    shortcutDragDepthRef.current = 0;

    const files = Array.from(e.dataTransfer.files);
    const shortcutFile = files.find((f) =>
      isSupportedShortcutFile(resolveDesktopFilePath(f))
    );
    if (shortcutFile) {
      const fallbackPath = resolveDesktopFilePath(shortcutFile);
      void handleApplyPickedOrDroppedFile(fallbackPath, shortcutFile);
      return;
    }

    const droppedFile = files.find((f) => f.type.startsWith('image/'));
    if (!droppedFile) {
      if (files.length > 0) {
        setCoverError('Перетягніть зображення або файл запуску (.exe, .lnk, .url)');
      }
      return;
    }
    loadImageFileAsCover(droppedFile, 'drop');
  };

  const handleSelectCandidate = async (candidate: CoverCandidate) => {
    userEditedCoverRef.current = true;
    setSelectedCandidateId(candidate.id);
    setCoverError(null);
    try {
      const dataUrl = isAppMode
        ? await appIconLookupAdapter.resolveAppIconDataUrl(candidate)
        : await coverLookupAdapter.resolveCoverDataUrl(candidate);
      if (dataUrl) {
        updateField('coverDataUrl', dataUrl);
      } else {
        setCoverError(
          isAppMode
            ? 'Не вдалося завантажити вибрану іконку'
            : 'Не вдалося завантажити вибрану обкладинку'
        );
      }
    } catch {
      setCoverError(
        isAppMode
          ? 'Не вдалося завантажити вибрану іконку'
          : 'Не вдалося завантажити вибрану обкладинку'
      );
    }
  };

  const handleLaunchTargetChange = (nextLaunchTarget: string) => {
    const wasNameEmpty = values.name.trim().length === 0;
    const extracted = wasNameEmpty
      ? extractGameNameFromLaunchTarget(nextLaunchTarget) ??
        (isAppMode
          ? (matchKnownAppIcon(nextLaunchTarget)?.entry.title ??
            extractAppSearchTerms(nextLaunchTarget)[0] ??
            null)
          : null)
      : null;

    setValues((prev) => ({
      ...prev,
      launchTarget: nextLaunchTarget,
      name:
        prev.name.trim().length === 0 && extracted ? extracted : prev.name,
    }));

    setErrors((prev) => {
      if (!prev.launchTarget && !(extracted && prev.name)) return prev;
      const next = { ...prev };
      delete next.launchTarget;
      if (extracted) {
        delete next.name;
      }
      return next;
    });

    if (isAppMode) {
      const effectiveName = values.name.trim() || extracted || '';
      if (
        !values.coverDataUrl &&
        !userEditedCoverRef.current &&
        (nextLaunchTarget.trim().length > 0 || effectiveName.length > 0)
      ) {
        void runAppIconSearch(nextLaunchTarget, effectiveName, {
          autoApplyFirst: true,
        });
      }
    } else if (extracted && !values.coverDataUrl) {
      void runCoverSearch(extracted);
    }
  };

  const handleToggleSaveBridge = () => {
    const nextEnabled = !values.saveBridgeEnabled;
    setValues((prev) => ({ ...prev, saveBridgeEnabled: nextEnabled }));
    if (!nextEnabled) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next.gameSaveDir;
        delete next.saveFileName;
        delete next.storageRootDir;
        return next;
      });
    }
  };

  const handleApplyPickedOrDroppedFile = async (
    rawPath: string,
    file: File | null
  ) => {
    let effectiveTarget = rawPath.trim();
    let iconHint = effectiveTarget;
    let inspectedName: string | null = null;
    let directPoster: string | null = null;

    if (file) {
      const inspected = await appIconLookupAdapter
        .extractFromFile(file)
        .catch(() => null);
      if (inspected) {
        if (inspected.resolvedLaunchTarget) {
          effectiveTarget = inspected.resolvedLaunchTarget;
        }
        iconHint = inspected.iconLocationHint || effectiveTarget;
        inspectedName = inspected.suggestedName;
        directPoster = inspected.posterDataUrl;
      }
    }

    const wasNameEmpty = values.name.trim().length === 0;
    const extractedName = wasNameEmpty
      ? extractGameNameFromLaunchTarget(effectiveTarget) ??
        inspectedName ??
        extractGameNameFromLaunchTarget(rawPath) ??
        (isAppMode
          ? (matchKnownAppIcon(iconHint)?.entry.title ??
            extractAppSearchTerms(iconHint)[0] ??
            null)
          : null)
      : null;

    const effectiveName = values.name.trim() || extractedName || '';

    if (directPoster) {
      const fileCandidate: CoverCandidate = {
        id: 'file-embedded-icon',
        title: 'Іконка з файлу',
        thumbnailDataUrl: directPoster,
      };
      extractedFileCandidateRef.current = fileCandidate;
      userEditedCoverRef.current = false;
      setCoverError(null);
      setCoverLookupEmpty(false);
      setSelectedCandidateId(fileCandidate.id);
      setCoverCandidates([fileCandidate]);
      setValues((prev) => ({
        ...prev,
        launchTarget: effectiveTarget,
        name:
          prev.name.trim().length === 0 && extractedName
            ? extractedName
            : prev.name,
        coverDataUrl: directPoster,
      }));
      setErrors((prev) => {
        if (!prev.launchTarget && !(extractedName && prev.name)) return prev;
        const next = { ...prev };
        delete next.launchTarget;
        if (extractedName) {
          delete next.name;
        }
        return next;
      });

      if (isAppMode) {
        lastAutoSearchedKeyRef.current = `${effectiveTarget.trim()}|${effectiveName}`;
        void runAppIconSearch(effectiveTarget, effectiveName, {
          autoApplyFirst: false,
        });
      } else if (effectiveName) {
        void runCoverSearch(effectiveName);
      }
      return;
    }

    extractedFileCandidateRef.current = null;
    setValues((prev) => ({
      ...prev,
      launchTarget: effectiveTarget,
      name:
        prev.name.trim().length === 0 && extractedName
          ? extractedName
          : prev.name,
    }));
    setErrors((prev) => {
      if (!prev.launchTarget && !(extractedName && prev.name)) return prev;
      const next = { ...prev };
      delete next.launchTarget;
      if (extractedName) {
        delete next.name;
      }
      return next;
    });

    if (isAppMode) {
      if (
        !values.coverDataUrl &&
        !userEditedCoverRef.current &&
        (effectiveTarget.trim().length > 0 || effectiveName.length > 0)
      ) {
        void runAppIconSearch(effectiveTarget, effectiveName, {
          autoApplyFirst: true,
        });
      }
    } else if (extractedName && !values.coverDataUrl) {
      void runCoverSearch(extractedName);
    }
  };

  const handleBrowseLaunchTarget = async () => {
    const picked = dialogAdapter.pickLaunchTargetWithFile
      ? await dialogAdapter.pickLaunchTargetWithFile()
      : (() => {
          return dialogAdapter.pickLaunchTarget().then((p) =>
            p ? { launchTarget: p, file: null } : null
          );
        })();
    const resolved = await picked;
    if (!resolved) {
      return;
    }
    await handleApplyPickedOrDroppedFile(resolved.launchTarget, resolved.file);
  };

  const handlePickSaveFile = async () => {
    const picked = await dialogAdapter.pickSaveFile();
    if (!picked) {
      return;
    }

    setValues((prev) => ({
      ...prev,
      gameSaveDir: picked.dir ? picked.dir : prev.gameSaveDir,
      saveFileName: picked.fileName || prev.saveFileName,
    }));

    setErrors((prev) => {
      const next = { ...prev };
      if (picked.dir) {
        delete next.gameSaveDir;
      }
      if (picked.fileName) {
        delete next.saveFileName;
      }
      return next;
    });

    if (picked.dir && picked.fileName) {
      onToast?.('Папку та файл сейву заповнено автоматично', 'success');
    } else if (picked.fileName && !dialogAdapter.isNative) {
      onToast?.(
        `Обрано файл ${picked.fileName}. Повний шлях папки автоматично підставляється у Windows-версії (.exe)`,
        'info'
      );
    }
  };

  const handleSaveModeChange = (nextMode: SaveMode) => {
    setValues((prev) => ({ ...prev, saveMode: nextMode }));
    if (nextMode === 'folder') {
      setErrors((prev) => {
        if (!prev.saveFileName) return prev;
        const next = { ...prev };
        delete next.saveFileName;
        return next;
      });
    }
  };

  const handleBrowseSaveDir = async () => {
    const pickedFolder = await dialogAdapter.pickFolder(values.gameSaveDir);
    if (pickedFolder) {
      updateField('gameSaveDir', pickedFolder);
      return;
    }
    if (!dialogAdapter.isNative) {
      onToast?.(
        'Нативний вибір папки доступний у Windows-версії (.exe)',
        'info'
      );
    }
  };

  const handleBrowseStorageRoot = async () => {
    const pickedFolder = await dialogAdapter.pickFolder(values.storageRootDir);
    if (pickedFolder) {
      updateField('storageRootDir', pickedFolder);
      return;
    }
    if (!dialogAdapter.isNative) {
      onToast?.(
        'Нативний вибір папки доступний у Windows-версії (.exe)',
        'info'
      );
    }
  };

  const handleRemoveCover = () => {
    userEditedCoverRef.current = true;
    extractedFileCandidateRef.current = null;
    setCoverError(null);
    setSelectedCandidateId(null);
    updateField('coverDataUrl', null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErrors = validateGameForm(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const bridgeOn = !isAppMode && values.saveBridgeEnabled;
      const resolvedSaveMode: SaveMode = bridgeOn ? values.saveMode : 'file';
      await onSubmit({
        name: values.name.trim(),
        itemType: effectiveItemType,
        categoryId: values.categoryId ?? null,
        coverDataUrl: values.coverDataUrl,
        iconDataUrl: values.iconDataUrl ?? null,
        gameSaveDir: bridgeOn ? values.gameSaveDir.trim() : '',
        saveFileName:
          bridgeOn && resolvedSaveMode !== 'folder'
            ? values.saveFileName.trim()
            : '',
        storageRootDir: bridgeOn
          ? values.storageRootDir.trim()
          : values.storageRootDir.trim() || defaultStorageRootDir,
        launchTarget: values.launchTarget.trim(),
        saveBridgeEnabled: bridgeOn,
        saveMode: resolvedSaveMode,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedCategoryObj =
    categories.find((cat) => cat.id === values.categoryId) ?? null;

  const previewCoverSrc =
    values.coverDataUrl ?? generateFallbackCover(values.name, effectiveItemType);
  const subfolderPreview = buildProfileStoragePreview(
    values.storageRootDir,
    values.name,
    values.saveMode
  );
  const isFolderMode = values.saveMode === 'folder';
  const canSearchCovers = isAppMode
    ? (values.name.trim().length > 0 || values.launchTarget.trim().length > 0) &&
      !isSearchingCovers
    : values.name.trim().length > 0 && !isSearchingCovers;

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
        onDragEnter={(e) => {
          if (e.dataTransfer?.types.includes('Files')) {
            e.preventDefault();
            shortcutDragDepthRef.current += 1;
            setIsShortcutDragOver(true);
          }
        }}
        onDragOver={(e) => {
          if (e.dataTransfer?.types.includes('Files')) {
            e.preventDefault();
          }
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            shortcutDragDepthRef.current = 0;
            setIsShortcutDragOver(false);
          } else {
            shortcutDragDepthRef.current = Math.max(
              0,
              shortcutDragDepthRef.current - 1
            );
            if (shortcutDragDepthRef.current === 0) {
              setIsShortcutDragOver(false);
            }
          }
        }}
        onDrop={(e) => {
          shortcutDragDepthRef.current = 0;
          setIsShortcutDragOver(false);
          const files = Array.from(e.dataTransfer.files ?? []);
          const shortcutFile = files.find((f) =>
            isSupportedShortcutFile(resolveDesktopFilePath(f))
          );
          if (!shortcutFile) return;
          e.preventDefault();
          e.stopPropagation();
          const fallbackPath = resolveDesktopFilePath(shortcutFile);
          void handleApplyPickedOrDroppedFile(fallbackPath, shortcutFile);
        }}
        className={`w-full max-w-[760px] max-h-[90vh] flex flex-col rounded-2xl bg-[var(--siena-surface)] shadow-[var(--siena-shadow-modal)] overflow-hidden transition-colors border ${
          isShortcutDragOver
            ? 'border-[var(--siena-accent)] ring-1 ring-[rgba(var(--siena-accent-rgb),0.5)]'
            : 'border-[var(--siena-border-strong)]'
        }`}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--siena-border)] flex items-center justify-between shrink-0">
          <h2 id={titleId} className="text-[17px] font-semibold text-[var(--siena-text)]">
            {mode === 'edit'
              ? isAppMode
                ? 'Налаштування програми'
                : 'Налаштування гри'
              : isAppMode
                ? 'Додати програму'
                : 'Додати гру'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити вікно"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--siena-text-muted)] hover:text-[var(--siena-text)] hover:bg-[var(--siena-hover-overlay)] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form
          onSubmit={handleSubmit}
          className="flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          <div className="flex-1 overflow-y-auto p-6">
            <div className="grid grid-cols-1 md:grid-cols-[192px_1fr] gap-6">
              {/* Left Column: 2:3 Cover Preview (Drag & Drop + Ctrl+V + Lookup) */}
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[12.5px] font-medium text-[var(--siena-text-secondary)]">
                    Обкладинка
                  </span>
                  <span className="text-[11px] text-[var(--siena-text-muted)]">
                    Ctrl+V / Drop
                  </span>
                </div>

                <div
                  data-testid="cover-drop-zone"
                  onDragEnter={(e) => {
                    e.preventDefault();
                    setIsDragOver(true);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (!isDragOver) setIsDragOver(true);
                  }}
                  onDragLeave={(e) => {
                    if (
                      e.currentTarget.contains(e.relatedTarget as Node | null)
                    ) {
                      return;
                    }
                    setIsDragOver(false);
                  }}
                  onDrop={handleCoverDrop}
                  className={`relative w-full max-w-[192px] aspect-[2/3] rounded-xl overflow-hidden bg-[var(--siena-surface-inset)] transition-all ${
                    isDragOver
                      ? 'border-2 border-dashed border-[var(--siena-accent)] shadow-[0_0_20px_rgba(var(--siena-accent-rgb),0.22)]'
                      : 'border border-[var(--siena-border-strong)]'
                  }`}
                >
                  <img
                    src={previewCoverSrc}
                    alt={values.name || 'Попередній перегляд обкладинки'}
                    className={`w-full h-full object-cover transition-opacity ${
                      isDragOver ? 'opacity-35' : 'opacity-100'
                    }`}
                  />

                  {isDragOver && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-[var(--siena-surface-inset)]/80 text-center px-3 pointer-events-none">
                      <Upload
                        className="w-5 h-5 text-[var(--siena-accent)]"
                        aria-hidden="true"
                      />
                      <span className="text-[12px] font-medium text-[var(--siena-accent-text)]">
                        Відпустіть зображення
                      </span>
                    </div>
                  )}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleCoverUpload}
                  tabIndex={-1}
                  aria-hidden="true"
                  className="sr-only"
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full px-3 py-2 rounded-lg bg-[var(--siena-surface-2)] hover:bg-[var(--siena-surface-2-hover)] border border-[var(--siena-border)] text-[12px] font-medium text-[var(--siena-text-secondary)] inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <ImagePlus
                    className="w-3.5 h-3.5 text-[var(--siena-accent)] shrink-0"
                    aria-hidden="true"
                  />
                  <span>Завантажити файл</span>
                </button>

                {existingProjects.some((p) => p.coverDataUrl || p.iconDataUrl) && (
                  <button
                    type="button"
                    onClick={() => setPickFromProjectTarget('cover')}
                    className="w-full px-3 py-1.5 rounded-lg bg-[var(--siena-surface-2)] hover:bg-[var(--siena-surface-2-hover)] border border-[var(--siena-border)] text-[11.5px] font-medium text-[var(--siena-text-secondary)] inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span>З іншого проєкту</span>
                  </button>
                )}

                <button
                  type="button"
                  data-testid="auto-fetch-cover-btn"
                  disabled={!canSearchCovers}
                  onClick={() => {
                    if (isAppMode) {
                      userEditedCoverRef.current = false;
                      void runAppIconSearch(values.launchTarget, values.name, {
                        autoApplyFirst: true,
                      });
                    } else {
                      void runCoverSearch(values.name);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-[rgba(var(--siena-accent-rgb),0.1)] hover:bg-[rgba(var(--siena-accent-rgb),0.18)] disabled:opacity-45 disabled:cursor-not-allowed border border-[rgba(var(--siena-accent-rgb),0.35)] text-[12px] font-medium text-[var(--siena-accent-text)] inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  {isSearchingCovers ? (
                    <Loader2
                      className="w-3.5 h-3.5 animate-spin shrink-0"
                      aria-hidden="true"
                    />
                  ) : isAppMode ? (
                    <Sparkles
                      className="w-3.5 h-3.5 shrink-0"
                      aria-hidden="true"
                    />
                  ) : (
                    <Search
                      className="w-3.5 h-3.5 shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  <span>
                    {isSearchingCovers
                      ? isAppMode
                        ? 'Пошук іконки...'
                        : 'Пошук...'
                      : isAppMode
                        ? 'Підтягнути іконку'
                        : 'Знайти обкладинку'}
                  </span>
                </button>

                {values.coverDataUrl && (
                  <button
                    type="button"
                    onClick={handleRemoveCover}
                    className="w-full px-3 py-1 rounded-lg bg-transparent hover:bg-[var(--siena-hover-overlay)] text-[11.5px] text-[var(--siena-text-muted)] hover:text-[var(--siena-text)] transition-colors"
                  >
                    Прибрати обкладинку
                  </button>
                )}

                {/* Horizontal Cover / App Icon Candidates Strip */}
                {coverCandidates.length > 0 && (
                  <div
                    data-testid="cover-candidates-strip"
                    className="pt-1 flex flex-col gap-1.5"
                  >
                    <div className="grid grid-cols-3 gap-1.5">
                      {coverCandidates.map((candidate) => {
                        const isPicked = selectedCandidateId === candidate.id;
                        return (
                          <button
                            key={candidate.id}
                            type="button"
                            onClick={() => void handleSelectCandidate(candidate)}
                            title={candidate.title}
                            aria-label={`Обрати обкладинку ${candidate.title}`}
                            className={`relative aspect-[2/3] rounded-lg overflow-hidden bg-[var(--siena-surface-inset)] border transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] ${
                              isPicked
                                ? 'border-[var(--siena-accent)] ring-1 ring-[rgba(var(--siena-accent-rgb),0.6)] scale-[1.02]'
                                : 'border-[var(--siena-border-strong)] hover:border-[rgba(var(--siena-accent-rgb),0.6)]'
                            }`}
                          >
                            <img
                              src={candidate.thumbnailDataUrl}
                              alt={candidate.title}
                              className="w-full h-full object-cover"
                            />
                          </button>
                        );
                      })}
                    </div>

                    {isAppMode ? (
                      coverCandidates.some(
                        (cand) =>
                          cand.id === 'file-embedded-icon' ||
                          cand.id.startsWith('native-')
                      ) ? (
                        <p className="text-[10.5px] text-emerald-400/85 light:text-emerald-700 leading-snug">
                          Іконку витягнуто безпосередньо з файлу
                        </p>
                      ) : (
                        !appIconLookupAdapter.isNative && (
                          <p className="text-[10.5px] text-[var(--siena-text-muted)] leading-snug">
                            Щоб витягти іконку напряму з файлу, перетягніть або оберіть .exe через «Огляд»
                          </p>
                        )
                      )
                    ) : (
                      !coverLookupAdapter.isNative && (
                        <p className="text-[10.5px] text-[var(--siena-text-muted)] leading-snug">
                          У .exe версії обкладинки автоматично підтягуються зі Steam
                        </p>
                      )
                    )}
                  </div>
                )}

                {coverLookupEmpty && (
                  <p className="text-[11.5px] text-[var(--siena-text-muted)] leading-snug">
                    {isAppMode
                      ? 'Іконку за цією назвою не знайдено'
                      : 'Обкладинок за цією назвою не знайдено'}
                  </p>
                )}

                {/* Dedicated Square Icon for Icons Grid & Quick Overlays */}
                <div className="pt-2 mt-1 border-t border-[var(--siena-border)] flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[var(--siena-text-muted)]">
                      Окрема іконка (для швидких меню й сітки іконок)
                    </span>
                    {values.iconDataUrl && (
                      <button
                        type="button"
                        onClick={() => updateField('iconDataUrl', null)}
                        className="text-[11px] text-[var(--siena-text-muted)] hover:text-rose-400 transition-colors"
                      >
                        Очистити
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-10 h-10 rounded-xl bg-[var(--siena-surface-inset)] border border-[var(--siena-border)] overflow-hidden shrink-0 flex items-center justify-center">
                      {values.iconDataUrl ? (
                        <img
                          src={values.iconDataUrl}
                          alt=""
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <ImagePlus className="w-4 h-4 text-[var(--siena-text-muted)] opacity-60" />
                      )}
                    </div>
                    <input
                      ref={iconFileInputRef}
                      type="file"
                      accept="image/*"
                      tabIndex={-1}
                      aria-hidden="true"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          if (typeof reader.result === 'string') {
                            updateField('iconDataUrl', reader.result);
                          }
                        };
                        reader.readAsDataURL(file);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => iconFileInputRef.current?.click()}
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-[var(--siena-surface-2)] hover:bg-[var(--siena-surface-2-hover)] border border-[var(--siena-border)] text-[11.5px] text-[var(--siena-text-secondary)] transition-colors"
                    >
                      Обрати файл
                    </button>
                    <button
                      type="button"
                      disabled={isExtractingIcon || (!values.launchTarget.trim() && !values.name.trim())}
                      onClick={() => {
                        void (async () => {
                          setIsExtractingIcon(true);
                          try {
                            const rawNative =
                              values.launchTarget.trim() &&
                              window.sienaDesktop?.covers?.extractAppIcon
                                ? await window.sienaDesktop.covers.extractAppIcon(
                                    values.launchTarget.trim()
                                  )
                                : null;
                            const resolved =
                              rawNative ||
                              (await appIconLookupAdapter.autoResolveAppIcon(
                                values.launchTarget,
                                values.name || 'app'
                              ));
                            if (resolved) {
                              updateField('iconDataUrl', resolved);
                              onToast?.('Іконку підтягнуто', 'success');
                            } else {
                              onToast?.('Не вдалося знайти іконку', 'info');
                            }
                          } finally {
                            setIsExtractingIcon(false);
                          }
                        })();
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-[var(--siena-surface-2)] hover:bg-[var(--siena-surface-2-hover)] disabled:opacity-45 border border-[var(--siena-border)] text-[11.5px] text-[var(--siena-text-secondary)] transition-colors"
                    >
                      {isExtractingIcon ? '...' : 'З ярлика'}
                    </button>
                  </div>
                  {existingProjects.some((p) => p.iconDataUrl || p.coverDataUrl) && (
                    <button
                      type="button"
                      onClick={() => setPickFromProjectTarget('icon')}
                      className="w-full px-2.5 py-1 rounded-lg bg-[var(--siena-surface-2)] hover:bg-[var(--siena-surface-2-hover)] border border-[var(--siena-border)] text-[11px] text-[var(--siena-text-secondary)] transition-colors"
                    >
                      Обрати з іншого проєкту
                    </button>
                  )}

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isExtractingIcon}
                      onClick={() => {
                        void (async () => {
                          const picked = await dialogAdapter.pickLaunchTarget();
                          if (!picked) return;
                          setIsExtractingIcon(true);
                          try {
                            const rawNative =
                              window.sienaDesktop?.covers?.extractAppIcon
                                ? await window.sienaDesktop.covers.extractAppIcon(
                                    picked
                                  )
                                : null;
                            const resolved =
                              rawNative ||
                              (await appIconLookupAdapter.autoResolveAppIcon(
                                picked,
                                values.name || 'app'
                              ));
                            if (resolved) {
                              updateField('iconDataUrl', resolved);
                              onToast?.('Іконку витягнуто з файлу', 'success');
                            } else {
                              onToast?.(
                                'Не вдалося витягти іконку з вибраного файлу',
                                'warning'
                              );
                            }
                          } finally {
                            setIsExtractingIcon(false);
                          }
                        })();
                      }}
                      className="flex-1 px-2.5 py-1 rounded-lg bg-[var(--siena-surface-2)] hover:bg-[var(--siena-surface-2-hover)] disabled:opacity-45 border border-[var(--siena-border)] text-[11px] text-[var(--siena-text-secondary)] transition-colors"
                    >
                      Витягти з .exe
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const nextOpen = !showIconSearch;
                        setShowIconSearch(nextOpen);
                        if (nextOpen && !iconSearchQuery.trim()) {
                          const baseName = values.name.trim();
                          const defaultQuery = baseName
                            ? `${baseName} ${isAppMode ? 'app icon png' : 'game icon png'}`
                            : '';
                          setIconSearchQuery(defaultQuery);
                        }
                      }}
                      className="flex-1 px-2.5 py-1 rounded-lg bg-[rgba(var(--siena-accent-rgb),0.1)] hover:bg-[rgba(var(--siena-accent-rgb),0.18)] border border-[rgba(var(--siena-accent-rgb),0.35)] text-[11px] font-medium text-[var(--siena-accent-text)] transition-colors"
                    >
                      Пошук іконки
                    </button>
                  </div>

                  {showIconSearch && (
                    <div className="mt-1 p-2 rounded-xl bg-[var(--siena-surface-inset)] border border-[var(--siena-border-strong)] flex flex-col gap-2">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={iconSearchQuery}
                          onChange={(e) => setIconSearchQuery(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void (async () => {
                                const q = iconSearchQuery.trim();
                                if (!q || isSearchingWebIcons) return;
                                setIsSearchingWebIcons(true);
                                try {
                                  const webResults = window.sienaDesktop?.covers?.searchWebIcons
                                    ? await window.sienaDesktop.covers.searchWebIcons(q)
                                    : await appIconLookupAdapter.searchAppIcons(q);
                                  setIconSearchResults(webResults);
                                  if (webResults.length === 0) {
                                    onToast?.('Іконок за цим запитом не знайдено', 'info');
                                  }
                                } finally {
                                  setIsSearchingWebIcons(false);
                                }
                              })();
                            }
                          }}
                          placeholder="Назва + icon png..."
                          className="flex-1 min-w-0 bg-[var(--siena-surface)] border border-[var(--siena-border)] focus:border-[var(--siena-accent)] rounded-lg px-2 py-1 text-[11.5px] text-[var(--siena-text)] focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={isSearchingWebIcons || !iconSearchQuery.trim()}
                          onClick={() => {
                            void (async () => {
                              const q = iconSearchQuery.trim();
                              if (!q || isSearchingWebIcons) return;
                              setIsSearchingWebIcons(true);
                              try {
                                const webResults = window.sienaDesktop?.covers?.searchWebIcons
                                  ? await window.sienaDesktop.covers.searchWebIcons(q)
                                  : await appIconLookupAdapter.searchAppIcons(q);
                                setIconSearchResults(webResults);
                                if (webResults.length === 0) {
                                  onToast?.('Іконок за цим запитом не знайдено', 'info');
                                }
                              } finally {
                                setIsSearchingWebIcons(false);
                              }
                            })();
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[var(--siena-accent)] text-[var(--siena-accent-contrast)] text-[11px] font-semibold disabled:opacity-45"
                        >
                          {isSearchingWebIcons ? '...' : 'Шукати'}
                        </button>
                      </div>

                      {iconSearchResults.length > 0 && (
                        <div className="grid grid-cols-3 gap-1.5">
                          {iconSearchResults.map((cand) => (
                            <button
                              key={cand.id}
                              type="button"
                              onClick={() => {
                                updateField('iconDataUrl', cand.thumbnailDataUrl);
                                setShowIconSearch(false);
                              }}
                              className="aspect-square rounded-lg overflow-hidden bg-[var(--siena-surface-2)] border border-[var(--siena-border)] hover:border-[var(--siena-accent)] transition-colors"
                            >
                              <img
                                src={cand.thumbnailDataUrl}
                                alt={cand.title}
                                className="w-full h-full object-cover"
                              />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {pickFromProjectTarget && (
                    <div className="mt-1 p-2 rounded-xl bg-[var(--siena-surface-inset)] border border-[var(--siena-border-strong)] max-h-[200px] overflow-y-auto flex flex-col gap-1.5">
                      <div className="flex items-center justify-between text-[11px] font-medium text-[var(--siena-text-muted)]">
                        <span>
                          {pickFromProjectTarget === 'icon'
                            ? 'Оберіть іконку з проєкту:'
                            : 'Оберіть обкладинку з проєкту:'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setPickFromProjectTarget(null)}
                          className="text-[var(--siena-text-muted)] hover:text-[var(--siena-text)]"
                        >
                          Закрити
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {existingProjects
                          .filter((p) =>
                            pickFromProjectTarget === 'icon'
                              ? Boolean(p.iconDataUrl || p.coverDataUrl)
                              : Boolean(p.coverDataUrl || p.iconDataUrl)
                          )
                          .map((p) => {
                            const src =
                              pickFromProjectTarget === 'icon'
                                ? p.iconDataUrl || p.coverDataUrl
                                : p.coverDataUrl || p.iconDataUrl;
                            if (!src) return null;
                            return (
                              <button
                                key={p.id}
                                type="button"
                                title={p.name}
                                onClick={() => {
                                  if (pickFromProjectTarget === 'icon') {
                                    updateField('iconDataUrl', src);
                                  } else {
                                    updateField('coverDataUrl', src);
                                  }
                                  setPickFromProjectTarget(null);
                                }}
                                className="flex flex-col items-center gap-1 p-1 rounded-lg bg-[var(--siena-surface-2)] hover:bg-[var(--siena-hover-overlay)] border border-[var(--siena-border)] hover:border-[var(--siena-accent)] transition-colors"
                              >
                                <img
                                  src={src}
                                  alt={p.name}
                                  className="w-10 h-10 rounded object-cover"
                                />
                                <span className="text-[10px] text-[var(--siena-text-secondary)] truncate w-full text-center">
                                  {p.name}
                                </span>
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  )}
                </div>

                {coverError && (
                  <p className="text-[11.5px] text-rose-400 light:text-rose-600 leading-snug">
                    {coverError}
                  </p>
                )}
              </div>

              {/* Right Column: Game Metadata, Mode Switch & Conditional Bridge Fields */}
              <div className="flex flex-col gap-4">
                <div>
                  <label
                    htmlFor={nameId}
                    className="block text-[12.5px] font-medium text-[var(--siena-text-secondary)] mb-1.5"
                  >
                    {isAppMode ? 'Назва програми' : 'Назва гри'}{' '}
                    <span className="text-[var(--siena-accent-text)]">*</span>
                  </label>
                  <input
                    ref={nameInputRef}
                    id={nameId}
                    type="text"
                    value={values.name}
                    onChange={(e) => updateField('name', e.target.value)}
                    placeholder={
                      isAppMode
                        ? 'Наприклад: OBS Studio'
                        : 'Наприклад: Dark Souls III'
                    }
                    className={`w-full rounded-lg bg-[var(--siena-surface-inset)] border px-3 py-2 text-[13.5px] text-[var(--siena-text)] placeholder:text-[var(--siena-text-placeholder)] focus:outline-none transition-colors ${
                      errors.name
                        ? 'border-rose-500/70 focus:border-rose-400'
                        : 'border-[var(--siena-border)] focus:border-[rgba(var(--siena-accent-rgb),0.7)]'
                    }`}
                  />
                  {errors.name && (
                    <p className="mt-1 text-[12px] text-rose-400 light:text-rose-600">
                      {errors.name}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor={launchTargetId}
                    className="block text-[12.5px] font-medium text-[var(--siena-text-secondary)] mb-1.5"
                  >
                    {isAppMode
                      ? 'Запуск програми (.exe або .lnk)'
                      : 'Запуск гри (.exe, .lnk або steam://)'}{' '}
                    <span className="text-[var(--siena-accent-text)]">*</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id={launchTargetId}
                      type="text"
                      value={values.launchTarget}
                      onChange={(e) => handleLaunchTargetChange(e.target.value)}
                      placeholder={
                        isAppMode
                          ? 'C:\\Program Files\\obs-studio\\bin\\64bit\\obs64.exe'
                          : 'D:\\Games\\Dark Souls III - Shortcut.lnk або steam://rungameid/374320'
                      }
                      className={`flex-1 min-w-0 rounded-lg bg-[var(--siena-surface-inset)] border px-3 py-2 text-[13px] font-mono text-[var(--siena-text)] placeholder:text-[var(--siena-text-placeholder)] focus:outline-none transition-colors ${
                        errors.launchTarget
                          ? 'border-rose-500/70 focus:border-rose-400'
                          : 'border-[var(--siena-border)] focus:border-[rgba(var(--siena-accent-rgb),0.7)]'
                      }`}
                    />
                    <button
                      type="button"
                      data-testid="browse-launch-target-btn"
                      onClick={() => void handleBrowseLaunchTarget()}
                      className="px-3 py-2 rounded-lg bg-[var(--siena-surface-2)] hover:bg-[var(--siena-surface-2-hover)] border border-[var(--siena-border)] text-[12.5px] font-medium text-[var(--siena-text-secondary)] inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)]"
                    >
                      <FolderOpen
                        className="w-3.5 h-3.5 text-[var(--siena-accent)] shrink-0"
                        aria-hidden="true"
                      />
                      <span>Огляд</span>
                    </button>
                  </div>
                  {errors.launchTarget && (
                    <p className="mt-1 text-[12px] text-rose-400 light:text-rose-600">
                      {errors.launchTarget}
                    </p>
                  )}
                </div>

                {/* Optional Custom Category Picker (Custom React Dropdown — No Native select) */}
                <div ref={categoryDropdownRef} className="relative">
                  <label
                    htmlFor={categoryIdFieldId}
                    className="block text-[12.5px] font-medium text-[var(--siena-text-secondary)] mb-1.5"
                  >
                    Категорія
                  </label>
                  <button
                    id={categoryIdFieldId}
                    type="button"
                    data-testid="game-form-category-trigger"
                    aria-haspopup="listbox"
                    aria-expanded={isCategoryDropdownOpen}
                    onClick={() =>
                      setIsCategoryDropdownOpen((prev) => !prev)
                    }
                    className="w-full rounded-lg bg-[var(--siena-surface-inset)] border border-[var(--siena-border)] hover:border-[var(--siena-border-hover)] focus:border-[rgba(var(--siena-accent-rgb),0.7)] px-3 py-2 text-[13px] text-[var(--siena-text)] flex items-center justify-between gap-2 transition-colors focus:outline-none"
                  >
                    <span className="flex items-center gap-2 min-w-0 truncate">
                      <FolderKanban
                        className={`w-3.5 h-3.5 shrink-0 ${
                          selectedCategoryObj
                            ? 'text-[var(--siena-accent)]'
                            : 'text-[var(--siena-text-muted)]'
                        }`}
                        aria-hidden="true"
                      />
                      <span
                        className={`truncate ${
                          selectedCategoryObj
                            ? 'text-[var(--siena-text)]'
                            : 'text-[var(--siena-text-subtle)]'
                        }`}
                      >
                        {selectedCategoryObj
                          ? selectedCategoryObj.name
                          : 'Без категорії'}
                      </span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[var(--siena-text-muted)] shrink-0 transition-transform duration-150 ${
                        isCategoryDropdownOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {isCategoryDropdownOpen && (
                    <div
                      role="listbox"
                      aria-label="Вибір категорії"
                      data-testid="game-form-category-menu"
                      className="absolute left-0 right-0 mt-1.5 z-30 max-h-48 overflow-y-auto rounded-xl bg-[var(--siena-surface)] border border-[var(--siena-border-strong)] shadow-[var(--siena-shadow-modal)] p-1"
                    >
                      <button
                        type="button"
                        role="option"
                        aria-selected={!selectedCategoryObj}
                        data-testid="category-option-none"
                        onClick={() => {
                          updateField('categoryId', null);
                          setIsCategoryDropdownOpen(false);
                        }}
                        className={`w-full px-3 py-2 rounded-lg text-left text-[13px] flex items-center justify-between gap-2 transition-colors ${
                          !selectedCategoryObj
                            ? 'bg-[rgba(var(--siena-accent-rgb),0.14)] text-[var(--siena-accent-text)]'
                            : 'text-[var(--siena-text-secondary)] hover:bg-[var(--siena-hover-overlay)]'
                        }`}
                      >
                        <span>Без категорії</span>
                        {!selectedCategoryObj && (
                          <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        )}
                      </button>

                      {categories.map((cat) => {
                        const isPicked = selectedCategoryObj?.id === cat.id;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            role="option"
                            aria-selected={isPicked}
                            data-testid={`category-option-${cat.id}`}
                            onClick={() => {
                              updateField('categoryId', cat.id);
                              setIsCategoryDropdownOpen(false);
                            }}
                            className={`w-full px-3 py-2 rounded-lg text-left text-[13px] flex items-center justify-between gap-2 transition-colors ${
                              isPicked
                                ? 'bg-[rgba(var(--siena-accent-rgb),0.14)] text-[var(--siena-accent-text)]'
                                : 'text-[var(--siena-text-secondary)] hover:bg-[var(--siena-hover-overlay)]'
                            }`}
                          >
                            <span className="truncate">{cat.name}</span>
                            {isPicked && (
                              <Check
                                className="w-3.5 h-3.5 shrink-0"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Custom Toggle Switch: Керувати сейвами (міст) — Games only */}
                {!isAppMode && (
                  <div className="rounded-xl bg-[var(--siena-surface-inset-soft)] border border-[var(--siena-border-subtle)] px-4 py-3 flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <label
                        htmlFor={bridgeToggleId}
                        className="block text-[13px] font-semibold text-[var(--siena-text)] cursor-pointer"
                      >
                        Керувати сейвами (міст)
                      </label>
                      <p className="mt-0.5 text-[11.5px] text-[var(--siena-text-muted)] leading-snug">
                        Вимкніть, щоб використовувати гру просто як ярлик у
                        бібліотеці без підміни сейвів і бекапів
                      </p>
                    </div>

                    <button
                      id={bridgeToggleId}
                      type="button"
                      role="switch"
                      aria-checked={values.saveBridgeEnabled}
                      onClick={handleToggleSaveBridge}
                      className={`relative mt-0.5 w-11 h-6 rounded-full transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--siena-accent)] ${
                        values.saveBridgeEnabled
                          ? 'bg-[var(--siena-accent)]'
                          : 'bg-[var(--siena-switch-off-bg)] border border-[var(--siena-border-strong)]'
                      }`}
                    >
                      <span
                        className={`block w-4 h-4 rounded-full transition-transform duration-150 ${
                          values.saveBridgeEnabled
                            ? 'translate-x-6 bg-[var(--siena-accent-contrast)]'
                            : 'translate-x-1 bg-[var(--siena-switch-off-thumb)]'
                        }`}
                      />
                    </button>
                  </div>
                )}

                {/* Save Bridge Configuration Fields (hidden for apps and launcher-only mode) */}
                {!isAppMode && values.saveBridgeEnabled && (
                  <div className="flex flex-col gap-4">
                    {/* Save Mode Segmented Pill Toggle */}
                    <div className="flex flex-col gap-1.5">
                      <span className="text-[12.5px] font-medium text-[var(--siena-text-secondary)]">
                        Режим збережень
                      </span>
                      <div
                        role="radiogroup"
                        aria-label="Режим збережень"
                        data-testid="save-mode-group"
                        className="inline-flex p-1 rounded-xl bg-[var(--siena-surface-inset)] border border-[var(--siena-border)] w-full sm:w-fit"
                      >
                        <button
                          type="button"
                          role="radio"
                          aria-checked={!isFolderMode}
                          data-testid="save-mode-file"
                          onClick={() => handleSaveModeChange('file')}
                          className={`flex-1 sm:flex-none px-4 py-1.5 rounded-lg text-[12.5px] font-medium transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] ${
                            !isFolderMode
                              ? 'bg-[rgba(var(--siena-accent-rgb),0.16)] text-[var(--siena-accent-text)] border border-[rgba(var(--siena-accent-rgb),0.45)] shadow-[0_0_12px_rgba(var(--siena-accent-rgb),0.12)]'
                              : 'text-[var(--siena-text-muted)] hover:text-[var(--siena-text-secondary)] border border-transparent'
                          }`}
                        >
                          Один файл
                        </button>
                        <button
                          type="button"
                          role="radio"
                          aria-checked={isFolderMode}
                          data-testid="save-mode-folder"
                          onClick={() => handleSaveModeChange('folder')}
                          className={`flex-1 sm:flex-none px-4 py-1.5 rounded-lg text-[12.5px] font-medium transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] ${
                            isFolderMode
                              ? 'bg-[rgba(var(--siena-accent-rgb),0.16)] text-[var(--siena-accent-text)] border border-[rgba(var(--siena-accent-rgb),0.45)] shadow-[0_0_12px_rgba(var(--siena-accent-rgb),0.12)]'
                              : 'text-[var(--siena-text-muted)] hover:text-[var(--siena-text-secondary)] border border-transparent'
                          }`}
                        >
                          Вся папка
                        </button>
                      </div>
                      {isFolderMode && (
                        <p
                          data-testid="folder-mode-helper"
                          className="text-[11.5px] text-[var(--siena-text-muted)] leading-snug"
                        >
                          Синхронізується, бекапиться й підміняється весь вміст папки сейвів цілком
                        </p>
                      )}
                    </div>

                    {!isFolderMode && (
                      <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--siena-surface-2)] border border-[var(--siena-border-subtle)] px-3.5 py-2.5">
                        <span className="text-[12px] text-[var(--siena-text-subtle)] leading-snug">
                          Оберіть існуючий файл сейву, щоб заповнити папку й назву за 1 клік
                        </span>
                        <button
                          type="button"
                          data-testid="pick-save-file-btn"
                          onClick={() => void handlePickSaveFile()}
                          className="px-3 py-1.5 rounded-lg bg-[rgba(var(--siena-accent-rgb),0.12)] hover:bg-[rgba(var(--siena-accent-rgb),0.2)] border border-[rgba(var(--siena-accent-rgb),0.4)] text-[12px] font-medium text-[var(--siena-accent-text)] inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)]"
                        >
                          <FileSearch
                            className="w-3.5 h-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>Вибрати файл сейву</span>
                        </button>
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor={saveDirId}
                        className="block text-[12.5px] font-medium text-[var(--siena-text-secondary)] mb-1.5"
                      >
                        Папка сейвів гри <span className="text-[var(--siena-accent-text)]">*</span>
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          id={saveDirId}
                          type="text"
                          value={values.gameSaveDir}
                          onChange={(e) =>
                            updateField('gameSaveDir', e.target.value)
                          }
                          placeholder={
                            isFolderMode
                              ? 'C:\\Users\\User\\Documents\\My Games\\Skyrim Special Edition\\Saves'
                              : 'C:\\Users\\User\\AppData\\Roaming\\DarkSoulsIII\\0110000100000001'
                          }
                          className={`flex-1 min-w-0 rounded-lg bg-[var(--siena-surface-inset)] border px-3 py-2 text-[13px] font-mono text-[var(--siena-text)] placeholder:text-[var(--siena-text-placeholder)] focus:outline-none transition-colors ${
                            errors.gameSaveDir
                              ? 'border-rose-500/70 focus:border-rose-400'
                              : 'border-[var(--siena-border)] focus:border-[rgba(var(--siena-accent-rgb),0.7)]'
                          }`}
                        />
                        {isFolderMode && (
                          <button
                            type="button"
                            data-testid="browse-save-dir-btn"
                            onClick={() => void handleBrowseSaveDir()}
                            title="Огляд папки сейвів"
                            aria-label="Обрати папку сейвів гри"
                            className="px-3 py-2 rounded-lg bg-[var(--siena-surface-2)] hover:bg-[var(--siena-surface-2-hover)] border border-[var(--siena-border)] text-[12.5px] font-medium text-[var(--siena-text-secondary)] inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)]"
                          >
                            <FolderOpen
                              className="w-3.5 h-3.5 text-[var(--siena-accent)] shrink-0"
                              aria-hidden="true"
                            />
                            <span>Огляд</span>
                          </button>
                        )}
                      </div>
                      {errors.gameSaveDir && (
                        <p className="mt-1 text-[12px] text-rose-400 light:text-rose-600">
                          {errors.gameSaveDir}
                        </p>
                      )}
                    </div>

                    {!isFolderMode && (
                      <div>
                        <label
                          htmlFor={saveFileId}
                          className="block text-[12.5px] font-medium text-[var(--siena-text-secondary)] mb-1.5"
                        >
                          Назва файлу сейву{' '}
                          <span className="text-[var(--siena-accent-text)]">*</span>
                        </label>
                        <input
                          id={saveFileId}
                          type="text"
                          value={values.saveFileName}
                          onChange={(e) =>
                            updateField('saveFileName', e.target.value)
                          }
                          placeholder="DS30000.co2"
                          className={`w-full rounded-lg bg-[var(--siena-surface-inset)] border px-3 py-2 text-[13px] font-mono text-[var(--siena-text)] placeholder:text-[var(--siena-text-placeholder)] focus:outline-none transition-colors ${
                            errors.saveFileName
                              ? 'border-rose-500/70 focus:border-rose-400'
                              : 'border-[var(--siena-border)] focus:border-[rgba(var(--siena-accent-rgb),0.7)]'
                          }`}
                        />
                        {errors.saveFileName && (
                          <p className="mt-1 text-[12px] text-rose-400 light:text-rose-600">
                            {errors.saveFileName}
                          </p>
                        )}
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor={storageRootId}
                        className="block text-[12.5px] font-medium text-[var(--siena-text-secondary)] mb-1.5"
                      >
                        Базова папка-сховище{' '}
                        <span className="text-[var(--siena-accent-text)]">*</span>
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          id={storageRootId}
                          type="text"
                          value={values.storageRootDir}
                          onChange={(e) =>
                            updateField('storageRootDir', e.target.value)
                          }
                          placeholder="D:\Games\ProjectSiena"
                          className={`flex-1 min-w-0 rounded-lg bg-[var(--siena-surface-inset)] border px-3 py-2 text-[13px] font-mono text-[var(--siena-text)] placeholder:text-[var(--siena-text-placeholder)] focus:outline-none transition-colors ${
                            errors.storageRootDir
                              ? 'border-rose-500/70 focus:border-rose-400'
                              : 'border-[var(--siena-border)] focus:border-[rgba(var(--siena-accent-rgb),0.7)]'
                          }`}
                        />
                        <button
                          type="button"
                          data-testid="browse-storage-root-btn"
                          onClick={() => void handleBrowseStorageRoot()}
                          title="Огляд папки"
                          aria-label="Обрати базову папку-сховище"
                          className="px-3 py-2 rounded-lg bg-[var(--siena-surface-2)] hover:bg-[var(--siena-surface-2-hover)] border border-[var(--siena-border)] text-[12.5px] font-medium text-[var(--siena-text-secondary)] inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)]"
                        >
                          <FolderOpen
                            className="w-3.5 h-3.5 text-[var(--siena-accent)] shrink-0"
                            aria-hidden="true"
                          />
                          <span>Огляд</span>
                        </button>
                      </div>
                      {errors.storageRootDir && (
                        <p className="mt-1 text-[12px] text-rose-400 light:text-rose-600">
                          {errors.storageRootDir}
                        </p>
                      )}

                      {/* Live Subfolder Path Preview */}
                      <div className="mt-2 px-3 py-2 rounded-lg bg-[var(--siena-surface-inset-soft)] border border-[var(--siena-border-subtle)] text-[11.5px] text-[var(--siena-text-muted)] flex flex-col gap-0.5">
                        <span>Підпапка профілів гри:</span>
                        <code
                          data-testid="storage-preview-path"
                          className="font-mono text-[var(--siena-accent-text)] break-all"
                        >
                          {subfolderPreview}
                        </code>
                      </div>
                    </div>

                    {/* Cloud Saves Tip */}
                    <div
                      data-testid="cloud-saves-tip"
                      className="rounded-xl bg-[var(--siena-surface-2)] border border-[var(--siena-border-subtle)] px-3.5 py-2.5 flex items-start gap-2.5"
                    >
                      <Info
                        className="w-4 h-4 text-[var(--siena-accent-text)] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <p className="text-[12px] text-[var(--siena-text-subtle)] leading-relaxed">
                        Порада: для стабільної підміни сейвів краще вимкнути
                        хмарні збереження (Steam Cloud, Epic Cloud тощо) у
                        налаштуваннях гри, щоб хмара не перезаписувала локальний
                        файл.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-[var(--siena-border)] bg-[var(--siena-surface-footer)] flex items-center justify-between gap-3 shrink-0">
            <div>
              {mode === 'edit' && onRequestDelete && (
                <button
                  type="button"
                  onClick={onRequestDelete}
                  className="px-3.5 py-2 rounded-lg border border-rose-500/25 bg-rose-500/[0.08] hover:bg-rose-500/[0.16] text-rose-300 light:text-rose-700 text-[13px] font-medium inline-flex items-center gap-2 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isAppMode ? 'Видалити програму' : 'Видалити гру'}</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5">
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
                className="px-5 py-2 rounded-lg bg-gradient-to-b from-[var(--siena-accent)] to-[var(--siena-accent-dark)] hover:from-[var(--siena-accent-light)] hover:to-[var(--siena-accent)] disabled:opacity-60 text-[var(--siena-accent-contrast)] text-[13px] font-semibold transition-all"
              >
                {mode === 'edit'
                  ? 'Зберегти зміни'
                  : isAppMode
                    ? 'Зберегти програму'
                    : 'Зберегти гру'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

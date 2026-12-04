import type { AppView } from '../types/bridge';

export interface KeyboardShortcutEventLike {
  code: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey?: boolean;
}

export interface ShortcutContext {
  activeView: AppView;
  hasOpenModal: boolean;
  isIslandExpanded: boolean;
  hasSearchQuery: boolean;
  hasActiveCategory?: boolean;
  hasSelectedGameAndProfile: boolean;
  profileCount: number;
  isEditableTarget: boolean;
}

export type ShortcutCommand =
  | { type: 'focus_search' }
  | { type: 'open_add_game' }
  | { type: 'launch_game' }
  | { type: 'select_profile'; index: number }
  | { type: 'hub_open_view'; view: 'library' | 'apps' }
  | { type: 'escape' };

interface EditableElementLike {
  tagName?: string;
  isContentEditable?: boolean;
  getAttribute?: (name: string) => string | null;
}

/**
 * Checks whether the active/target element is an editable text control
 * so single-key shortcuts like Digit1..Digit9 never interfere with typing.
 */
export function isEditableElement(target: unknown): boolean {
  if (!target || typeof target !== 'object') {
    return false;
  }

  const el = target as EditableElementLike;
  const tag = typeof el.tagName === 'string' ? el.tagName.toUpperCase() : '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }
  if (el.isContentEditable === true) {
    return true;
  }
  if (typeof el.getAttribute === 'function') {
    const contentEditable = el.getAttribute('contenteditable');
    if (contentEditable === '' || contentEditable === 'true') {
      return true;
    }
  }

  return false;
}

/**
 * Resolves desktop keyboard shortcuts strictly by physical `event.code`
 * (never `event.key`), ensuring identical behavior on Ukrainian (uk-UA)
 * and English (en-US) keyboard layouts.
 */
export function resolveKeyboardShortcut(
  event: KeyboardShortcutEventLike,
  context: ShortcutContext
): ShortcutCommand | null {
  const hasPrimaryModifier = event.ctrlKey || event.metaKey;

  // Escape: priority chain handled by caller (modal -> island -> search query -> open category)
  if (event.code === 'Escape') {
    if (
      context.hasOpenModal ||
      context.isIslandExpanded ||
      context.hasSearchQuery ||
      (context.activeView === 'categories' && Boolean(context.hasActiveCategory))
    ) {
      return { type: 'escape' };
    }
    return null;
  }

  // Ctrl + F: focus search input in Library / Apps
  if (hasPrimaryModifier && !event.altKey && event.code === 'KeyF') {
    return { type: 'focus_search' };
  }

  // Ctrl + N: open Add Game / Add App modal when no modal is open
  if (hasPrimaryModifier && !event.altKey && event.code === 'KeyN') {
    if (!context.hasOpenModal) {
      return { type: 'open_add_game' };
    }
    return null;
  }

  // Ctrl + Enter: swap & launch selected game or launch selected app (including inside open category)
  if (
    hasPrimaryModifier &&
    !event.altKey &&
    (event.code === 'Enter' || event.code === 'NumpadEnter')
  ) {
    const isLibraryContext =
      context.activeView === 'library' ||
      context.activeView === 'apps' ||
      (context.activeView === 'categories' && Boolean(context.hasActiveCategory));
    if (
      isLibraryContext &&
      !context.hasOpenModal &&
      context.hasSelectedGameAndProfile
    ) {
      return { type: 'launch_game' };
    }
    return null;
  }

  // 1..9 (Digit1..Digit9 without modifiers):
  // - On Hub: Digit1 -> Ігри ('library'), Digit2 -> Програми ('apps')
  // - On Library: quick-select save profile #1..#9
  if (
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey &&
    /^Digit[1-9]$/.test(event.code)
  ) {
    if (!context.hasOpenModal && !context.isEditableTarget) {
      if (context.activeView === 'hub') {
        if (event.code === 'Digit1') {
          return { type: 'hub_open_view', view: 'library' };
        }
        if (event.code === 'Digit2') {
          return { type: 'hub_open_view', view: 'apps' };
        }
        return null;
      }

      if (
        context.activeView === 'library' ||
        (context.activeView === 'categories' && Boolean(context.hasActiveCategory))
      ) {
        const index = Number(event.code.slice(5)) - 1;
        if (index >= 0 && index < context.profileCount) {
          return { type: 'select_profile', index };
        }
      }
    }
    return null;
  }

  return null;
}

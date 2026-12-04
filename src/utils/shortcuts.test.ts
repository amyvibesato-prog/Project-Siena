import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isEditableElement,
  resolveKeyboardShortcut,
  type ShortcutContext,
} from './shortcuts';

const baseContext: ShortcutContext = {
  activeView: 'library',
  hasOpenModal: false,
  isIslandExpanded: false,
  hasSearchQuery: false,
  hasSelectedGameAndProfile: true,
  profileCount: 3,
  isEditableTarget: false,
};

test('isEditableElement detects inputs, textareas, and contentEditable elements', () => {
  assert.equal(isEditableElement({ tagName: 'INPUT' }), true);
  assert.equal(isEditableElement({ tagName: 'textarea' }), true);
  assert.equal(isEditableElement({ tagName: 'DIV', isContentEditable: true }), true);
  assert.equal(
    isEditableElement({
      tagName: 'DIV',
      getAttribute: (name: string) => (name === 'contenteditable' ? 'true' : null),
    }),
    true
  );
  assert.equal(isEditableElement({ tagName: 'BUTTON' }), false);
  assert.equal(isEditableElement(null), false);
});

test('resolveKeyboardShortcut matches Ctrl+F, Ctrl+N, and Ctrl+Enter strictly by e.code', () => {
  // Ctrl+F works on any view (e.g. Ukrainian layout where key would be 'а')
  assert.deepEqual(
    resolveKeyboardShortcut(
      { code: 'KeyF', ctrlKey: true, metaKey: false, altKey: false },
      { ...baseContext, activeView: 'settings' }
    ),
    { type: 'focus_search' }
  );

  // Ctrl+N opens Add Game only when no modal is open
  assert.deepEqual(
    resolveKeyboardShortcut(
      { code: 'KeyN', ctrlKey: true, metaKey: false, altKey: false },
      baseContext
    ),
    { type: 'open_add_game' }
  );
  assert.equal(
    resolveKeyboardShortcut(
      { code: 'KeyN', ctrlKey: true, metaKey: false, altKey: false },
      { ...baseContext, hasOpenModal: true }
    ),
    null
  );

  // Ctrl+Enter & Ctrl+NumpadEnter launch only on Library with selected game & profile
  assert.deepEqual(
    resolveKeyboardShortcut(
      { code: 'Enter', ctrlKey: true, metaKey: false, altKey: false },
      baseContext
    ),
    { type: 'launch_game' }
  );
  assert.deepEqual(
    resolveKeyboardShortcut(
      { code: 'NumpadEnter', ctrlKey: true, metaKey: false, altKey: false },
      baseContext
    ),
    { type: 'launch_game' }
  );
  assert.equal(
    resolveKeyboardShortcut(
      { code: 'Enter', ctrlKey: true, metaKey: false, altKey: false },
      { ...baseContext, activeView: 'backups' }
    ),
    null
  );
  assert.equal(
    resolveKeyboardShortcut(
      { code: 'Enter', ctrlKey: true, metaKey: false, altKey: false },
      { ...baseContext, hasSelectedGameAndProfile: false }
    ),
    null
  );
});

test('resolveKeyboardShortcut handles Digit1..Digit9 profile quick-select and ignores editable targets', () => {
  assert.deepEqual(
    resolveKeyboardShortcut(
      { code: 'Digit2', ctrlKey: false, metaKey: false, altKey: false },
      baseContext
    ),
    { type: 'select_profile', index: 1 }
  );

  // Out-of-range digit ignored
  assert.equal(
    resolveKeyboardShortcut(
      { code: 'Digit5', ctrlKey: false, metaKey: false, altKey: false },
      { ...baseContext, profileCount: 3 }
    ),
    null
  );

  // Ignored while typing inside input/textarea
  assert.equal(
    resolveKeyboardShortcut(
      { code: 'Digit1', ctrlKey: false, metaKey: false, altKey: false },
      { ...baseContext, isEditableTarget: true }
    ),
    null
  );

  // Ignored with Ctrl/Alt/Meta modifiers or when modal is open or outside Library
  assert.equal(
    resolveKeyboardShortcut(
      { code: 'Digit1', ctrlKey: true, metaKey: false, altKey: false },
      baseContext
    ),
    null
  );
  assert.equal(
    resolveKeyboardShortcut(
      { code: 'Digit1', ctrlKey: false, metaKey: false, altKey: false },
      { ...baseContext, hasOpenModal: true }
    ),
    null
  );
  assert.equal(
    resolveKeyboardShortcut(
      { code: 'Digit1', ctrlKey: false, metaKey: false, altKey: false },
      { ...baseContext, activeView: 'logs' }
    ),
    null
  );
});

test('resolveKeyboardShortcut handles Escape only when modal, island, or search query is active', () => {
  assert.equal(
    resolveKeyboardShortcut(
      { code: 'Escape', ctrlKey: false, metaKey: false, altKey: false },
      baseContext
    ),
    null
  );

  assert.deepEqual(
    resolveKeyboardShortcut(
      { code: 'Escape', ctrlKey: false, metaKey: false, altKey: false },
      { ...baseContext, hasOpenModal: true }
    ),
    { type: 'escape' }
  );

  assert.deepEqual(
    resolveKeyboardShortcut(
      { code: 'Escape', ctrlKey: false, metaKey: false, altKey: false },
      { ...baseContext, isIslandExpanded: true }
    ),
    { type: 'escape' }
  );

  assert.deepEqual(
    resolveKeyboardShortcut(
      { code: 'Escape', ctrlKey: false, metaKey: false, altKey: false },
      { ...baseContext, hasSearchQuery: true }
    ),
    { type: 'escape' }
  );
});

test('resolveKeyboardShortcut handles Digit1/Digit2 on Startup Hub and Ctrl+Enter on Apps view', () => {
  const hubContext: ShortcutContext = {
    ...baseContext,
    activeView: 'hub',
  };

  assert.deepEqual(
    resolveKeyboardShortcut(
      { code: 'Digit1', ctrlKey: false, metaKey: false, altKey: false },
      hubContext
    ),
    { type: 'hub_open_view', view: 'library' }
  );
  assert.deepEqual(
    resolveKeyboardShortcut(
      { code: 'Digit2', ctrlKey: false, metaKey: false, altKey: false },
      hubContext
    ),
    { type: 'hub_open_view', view: 'apps' }
  );
  // Digit3 is ignored on hub
  assert.equal(
    resolveKeyboardShortcut(
      { code: 'Digit3', ctrlKey: false, metaKey: false, altKey: false },
      hubContext
    ),
    null
  );
  // Ignored when modal is open or editable target is focused
  assert.equal(
    resolveKeyboardShortcut(
      { code: 'Digit1', ctrlKey: false, metaKey: false, altKey: false },
      { ...hubContext, hasOpenModal: true }
    ),
    null
  );
  assert.equal(
    resolveKeyboardShortcut(
      { code: 'Digit2', ctrlKey: false, metaKey: false, altKey: false },
      { ...hubContext, isEditableTarget: true }
    ),
    null
  );

  // Ctrl+Enter launches selected app in Apps view
  assert.deepEqual(
    resolveKeyboardShortcut(
      { code: 'Enter', ctrlKey: true, metaKey: false, altKey: false },
      { ...baseContext, activeView: 'apps', profileCount: 0 }
    ),
    { type: 'launch_game' }
  );
  // Digit1 does NOT select save profiles in Apps view
  assert.equal(
    resolveKeyboardShortcut(
      { code: 'Digit1', ctrlKey: false, metaKey: false, altKey: false },
      { ...baseContext, activeView: 'apps', profileCount: 0 }
    ),
    null
  );
});

test('resolveKeyboardShortcut handles Escape, Ctrl+Enter, and Digit1..9 inside an open category', () => {
  const openCategoryContext: ShortcutContext = {
    ...baseContext,
    activeView: 'categories',
    hasActiveCategory: true,
  };

  assert.deepEqual(
    resolveKeyboardShortcut(
      { code: 'Escape', ctrlKey: false, metaKey: false, altKey: false },
      openCategoryContext
    ),
    { type: 'escape' }
  );

  // Escape on Categories overview (no active category) does nothing
  assert.equal(
    resolveKeyboardShortcut(
      { code: 'Escape', ctrlKey: false, metaKey: false, altKey: false },
      { ...baseContext, activeView: 'categories', hasActiveCategory: false }
    ),
    null
  );

  // Ctrl+Enter launches selected item inside open category
  assert.deepEqual(
    resolveKeyboardShortcut(
      { code: 'Enter', ctrlKey: true, metaKey: false, altKey: false },
      openCategoryContext
    ),
    { type: 'launch_game' }
  );

  // Digit1 selects profile inside open category when profileCount > 0
  assert.deepEqual(
    resolveKeyboardShortcut(
      { code: 'Digit1', ctrlKey: false, metaKey: false, altKey: false },
      openCategoryContext
    ),
    { type: 'select_profile', index: 0 }
  );
});


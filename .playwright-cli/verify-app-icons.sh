#!/usr/bin/env bash
set -euo pipefail
trap "playwright-cli close >/dev/null 2>&1 || true" EXIT

playwright-cli open "http://localhost:3000/"
playwright-cli resize 1440 860

# Seed two added apps without coverDataUrl ("Telegram" and "Visual Studio Code")
playwright-cli eval "async () => {
  await new Promise((r) => setTimeout(r, 1100));
  const db = await new Promise((resolve, reject) => {
    const req = indexedDB.open('ProjectSienaDB', 4);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const tx = db.transaction(['games', 'settings'], 'readwrite');
  const gamesStore = tx.objectStore('games');
  const settingsStore = tx.objectStore('settings');

  const now = new Date().toISOString();
  gamesStore.put({
    id: 'app-test-telegram',
    slug: 'telegram',
    name: 'Telegram',
    itemType: 'app',
    categoryId: null,
    coverDataUrl: null,
    gameSaveDir: '',
    saveFileName: '',
    storageRootDir: 'D:\\\\Games\\\\ProjectSiena',
    launchTarget: 'C:\\\\Users\\\\User\\\\AppData\\\\Roaming\\\\Telegram Desktop\\\\Telegram.exe',
    saveBridgeEnabled: false,
    saveMode: 'file',
    activeProfileId: null,
    lastLaunchAt: now,
    lastSyncedMtime: null,
    lastSyncedHash: null,
    createdAt: now,
    updatedAt: now,
  });
  gamesStore.put({
    id: 'app-test-vscode',
    slug: 'visual-studio-code',
    name: 'Visual Studio Code',
    itemType: 'app',
    categoryId: null,
    coverDataUrl: null,
    gameSaveDir: '',
    saveFileName: '',
    storageRootDir: 'D:\\\\Games\\\\ProjectSiena',
    launchTarget: 'C:\\\\Users\\\\User\\\\AppData\\\\Local\\\\Programs\\\\Microsoft VS Code\\\\Code.exe',
    saveBridgeEnabled: false,
    saveMode: 'file',
    activeProfileId: null,
    lastLaunchAt: now,
    lastSyncedMtime: null,
    lastSyncedHash: null,
    createdAt: now,
    updatedAt: now,
  });

  const existingSettingsRec = await new Promise((res) => {
    const r = settingsStore.get('app_settings');
    r.onsuccess = () => res(r.result);
  });
  settingsStore.put({
    key: 'app_settings',
    value: {
      ...(existingSettingsRec?.value || {}),
      startupView: 'apps',
    },
  });

  await new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
  db.close();
  return 'seeded';
}"

# Reload directly into Apps view and wait for background icon auto-fetch
playwright-cli goto "http://localhost:3000/"
playwright-cli eval "async () => { await new Promise((r) => setTimeout(r, 3800)); return 'waited'; }"

echo "=== CHECK BACKFILLED ADDED APPS ==="
playwright-cli eval "async () => {
  const db = await new Promise((resolve, reject) => {
    const req = indexedDB.open('ProjectSienaDB', 4);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const tx = db.transaction(['games'], 'readonly');
  const store = tx.objectStore('games');
  const tg = await new Promise((res) => { const r = store.get('app-test-telegram'); r.onsuccess = () => res(r.result); });
  const vsc = await new Promise((res) => { const r = store.get('app-test-vscode'); r.onsuccess = () => res(r.result); });
  db.close();
  const tgImg = document.querySelector('[data-testid=game-card-app-test-telegram] img')?.getAttribute('src') || '';
  const vscImg = document.querySelector('[data-testid=game-card-app-test-vscode] img')?.getAttribute('src') || '';
  return {
    tgSavedPrefix: tg?.coverDataUrl ? tg.coverDataUrl.slice(0, 32) : null,
    vscSavedPrefix: vsc?.coverDataUrl ? vsc.coverDataUrl.slice(0, 32) : null,
    tgRenderedMatchesSaved: Boolean(tg?.coverDataUrl) && tgImg === tg.coverDataUrl,
    vscRenderedMatchesSaved: Boolean(vsc?.coverDataUrl) && vscImg === vsc.coverDataUrl,
  };
}"

playwright-cli screenshot --filename=.playwright-cli/apps-backfilled.png

echo "=== CHECK MODAL AUTO-FETCH WHEN ADDING NEW APP ==="
playwright-cli eval "() => {
  const addBtn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes('Додати програму'));
  addBtn?.click();
  return Boolean(addBtn);
}"
playwright-cli eval "async () => {
  await new Promise((r) => setTimeout(r, 150));
  const input = document.querySelector('input[placeholder*=\"obs64.exe\"]');
  if (!input) return 'no-input';
  const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  nativeSetter.call(input, 'C:\\\\Program Files\\\\VideoLAN\\\\VLC\\\\vlc.exe');
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 3500));
  const previewSrc = document.querySelector('[data-testid=cover-drop-zone] img')?.getAttribute('src') || '';
  const candCount = document.querySelectorAll('[data-testid=cover-candidates-strip] button').length;
  const nameVal = document.querySelector('input[placeholder*=\"OBS Studio\"]')?.value || '';
  return {
    autoExtractedName: nameVal,
    previewPrefix: previewSrc.slice(0, 32),
    isAutoAppliedRasterOrSvg: previewSrc.startsWith('data:image/webp') || previewSrc.startsWith('data:image/png') || previewSrc.includes('simpleicon') || previewSrc.includes('appBg'),
    candidateCount: candCount,
  };
}"

playwright-cli screenshot --filename=.playwright-cli/apps-modal-autofetch.png

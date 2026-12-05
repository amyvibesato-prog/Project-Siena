#!/usr/bin/env bash
set -euo pipefail
trap "playwright-cli close >/dev/null 2>&1 || true" EXIT

playwright-cli open "http://localhost:3000/"
playwright-cli resize 1440 860

# Navigate directly to Програми
playwright-cli eval "async () => {
  await new Promise((r) => setTimeout(r, 900));
  const appsBtn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes('Програми'));
  appsBtn?.click();
  await new Promise((r) => setTimeout(r, 300));
  return 'on-apps';
}"

echo "=== DROP REAL PE32+ .EXE WITH EMBEDDED 64x64 PNG ICON ONTO LIBRARY ==="
playwright-cli eval "async () => {
  // Draw a distinctive emerald-gold diamond icon on canvas -> export PNG bytes
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 64, 64);
  grad.addColorStop(0, '#10B981');
  grad.addColorStop(1, '#F59E0B');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(32, 32, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0B0D12';
  ctx.beginPath();
  ctx.moveTo(32, 12);
  ctx.lineTo(50, 32);
  ctx.lineTo(32, 52);
  ctx.lineTo(14, 32);
  ctx.closePath();
  ctx.fill();

  const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
  const iconPayload = new Uint8Array(await blob.arrayBuffer());

  // Pack PNG into valid PE32+ executable
  const eLfanew = 0x80;
  const optSize = 0xf0;
  const secOffset = eLfanew + 4 + 20 + optSize;
  const rsrcFileOffset = 0x400;
  const rsrcRva = 0x2000;
  const rsrcSize = 0x100 + iconPayload.byteLength + 16;
  const buf = new Uint8Array(rsrcFileOffset + rsrcSize);
  const view = new DataView(buf.buffer);
  view.setUint16(0, 0x5a4d, true);
  view.setUint32(0x3c, eLfanew, true);
  view.setUint32(eLfanew, 0x00004550, true);
  view.setUint16(eLfanew + 4 + 2, 1, true);
  view.setUint16(eLfanew + 4 + 16, optSize, true);
  const opt = eLfanew + 24;
  view.setUint16(opt, 0x020b, true);
  view.setUint32(opt + 108, 16, true);
  view.setUint32(opt + 112 + 16, rsrcRva, true);
  view.setUint32(opt + 112 + 20, rsrcSize, true);
  buf.set([0x2e, 0x72, 0x73, 0x72, 0x63], secOffset);
  view.setUint32(secOffset + 8, rsrcSize, true);
  view.setUint32(secOffset + 12, rsrcRva, true);
  view.setUint32(secOffset + 16, rsrcSize, true);
  view.setUint32(secOffset + 20, rsrcFileOffset, true);
  const r = rsrcFileOffset;
  view.setUint16(r + 14, 2, true);
  view.setUint32(r + 16, 3, true);
  view.setUint32(r + 20, 0x80000020, true);
  view.setUint32(r + 24, 14, true);
  view.setUint32(r + 28, 0x80000060, true);
  view.setUint16(r + 0x20 + 14, 1, true);
  view.setUint32(r + 0x20 + 16, 1, true);
  view.setUint32(r + 0x20 + 20, 0x80000038, true);
  view.setUint16(r + 0x38 + 14, 1, true);
  view.setUint32(r + 0x38 + 16, 0x0409, true);
  view.setUint32(r + 0x38 + 20, 0x0050, true);
  view.setUint32(r + 0x50, rsrcRva + 0x100, true);
  view.setUint32(r + 0x54, iconPayload.byteLength, true);
  view.setUint16(r + 0x60 + 14, 1, true);
  view.setUint32(r + 0x60 + 16, 1, true);
  view.setUint32(r + 0x60 + 20, 0x80000078, true);
  view.setUint16(r + 0x78 + 14, 1, true);
  view.setUint32(r + 0x78 + 16, 0x0409, true);
  view.setUint32(r + 0x78 + 20, 0x0090, true);
  view.setUint32(r + 0x90, rsrcRva + 0x0b0, true);
  view.setUint32(r + 0x94, 20, true);
  view.setUint16(r + 0xb0, 0, true);
  view.setUint16(r + 0xb2, 1, true);
  view.setUint16(r + 0xb4, 1, true);
  buf[r + 0xb6] = 64;
  buf[r + 0xb7] = 64;
  view.setUint16(r + 0xb6 + 4, 1, true);
  view.setUint16(r + 0xb6 + 6, 32, true);
  view.setUint32(r + 0xb6 + 8, iconPayload.byteLength, true);
  view.setUint16(r + 0xb6 + 12, 1, true);
  buf.set(iconPayload, r + 0x100);

  const file = new File([buf], 'CustomEmeraldTool.exe', { type: 'application/x-msdownload' });
  const dt = new DataTransfer();
  dt.items.add(file);
  const dropZone = document.querySelector('[data-testid=game-library-drop-zone]');
  dropZone.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));

  await new Promise((r2) => setTimeout(r2, 900));
  const previewSrc = document.querySelector('[data-testid=cover-drop-zone] img')?.getAttribute('src') || '';
  const candTitles = Array.from(document.querySelectorAll('[data-testid=cover-candidates-strip] button')).map((b) => b.getAttribute('title'));
  const nameVal = document.querySelector('input[placeholder*=\"OBS Studio\"]')?.value || '';
  const targetVal = document.querySelector('input[placeholder*=\"obs64.exe\"]')?.value || '';
  return {
    nameVal,
    targetVal,
    isComposedRasterPoster: previewSrc.startsWith('data:image/webp') || previewSrc.startsWith('data:image/png'),
    candTitles,
  };
}"

playwright-cli screenshot --filename=.playwright-cli/exe-drop-modal.png

echo "=== SAVE AND CHECK CARD IN LIBRARY, THEN DROP .EXE ONTO OPEN MODAL ==="
playwright-cli eval "async () => {
  const saveBtn = Array.from(document.querySelectorAll('button[type=submit]')).find((b) => b.textContent?.includes('Зберегти'));
  saveBtn?.click();
  await new Promise((r) => setTimeout(r, 450));
  const cards = Array.from(document.querySelectorAll('[data-testid^=game-card-]'));
  const customCard = cards.find((c) => c.textContent?.includes('CustomEmeraldTool'));
  const cardImg = customCard?.querySelector('img')?.getAttribute('src') || '';
  return {
    savedCardCount: cards.length,
    hasCardImgWebp: cardImg.startsWith('data:image/webp') || cardImg.startsWith('data:image/png'),
  };
}"

playwright-cli screenshot --filename=.playwright-cli/exe-saved-library.png

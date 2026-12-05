import assert from 'node:assert/strict';
import test from 'node:test';
import {
  decodeDibIconPayloadToRgba,
  extractIconFromPeBytes,
  parseLnkBinary,
  parseUrlShortcutText,
} from './fileIconExtractor';

function buildMinimalPeWithGroupIcon(options: {
  is64Bit?: boolean;
  iconPayload: Uint8Array;
  width: number;
  height: number;
  bitCount: number;
}): Uint8Array {
  const { is64Bit = false, iconPayload, width, height, bitCount } = options;
  const eLfanew = 0x80;
  const optSize = is64Bit ? 0xf0 : 0xe0;
  const secOffset = eLfanew + 4 + 20 + optSize;
  const rsrcFileOffset = 0x400;
  const rsrcRva = 0x2000;

  // Layout inside .rsrc (relative to rsrcFileOffset / rsrcRva):
  // 0x000: Root Dir (16 + 2*8 = 32 bytes -> types RT_ICON=3, RT_GROUP_ICON=14)
  // 0x020: Type 3 Dir (16 + 8 = 24 bytes -> id 1)
  // 0x038: Type 3 Id 1 Lang Dir (16 + 8 = 24 bytes -> lang 0)
  // 0x050: Type 3 DataEntry (16 bytes -> points to 0x100)
  // 0x060: Type 14 Dir (16 + 8 = 24 bytes -> id 1)
  // 0x078: Type 14 Id 1 Lang Dir (16 + 8 = 24 bytes -> lang 0)
  // 0x090: Type 14 DataEntry (16 bytes -> points to 0x0B0)
  // 0x0B0: GRPICONDIR (6 + 14 = 20 bytes)
  // 0x100: iconPayload
  const rsrcSize = 0x100 + iconPayload.byteLength + 16;
  const totalSize = rsrcFileOffset + rsrcSize;
  const buf = new Uint8Array(totalSize);
  const view = new DataView(buf.buffer);

  // DOS header
  view.setUint16(0, 0x5a4d, true); // 'MZ'
  view.setUint32(0x3c, eLfanew, true);

  // PE signature & COFF header
  view.setUint32(eLfanew, 0x00004550, true); // 'PE\0\0'
  view.setUint16(eLfanew + 4 + 2, 1, true); // NumberOfSections = 1
  view.setUint16(eLfanew + 4 + 16, optSize, true); // SizeOfOptionalHeader

  const opt = eLfanew + 24;
  view.setUint16(opt, is64Bit ? 0x020b : 0x010b, true);
  const rvaCountOff = opt + (is64Bit ? 108 : 92);
  const dataDirOff = opt + (is64Bit ? 112 : 96);
  view.setUint32(rvaCountOff, 16, true);
  // Resource Directory entry (index 2 -> +16)
  view.setUint32(dataDirOff + 16, rsrcRva, true);
  view.setUint32(dataDirOff + 20, rsrcSize, true);

  // Section header '.rsrc'
  buf.set([0x2e, 0x72, 0x73, 0x72, 0x63], secOffset);
  view.setUint32(secOffset + 8, rsrcSize, true);
  view.setUint32(secOffset + 12, rsrcRva, true);
  view.setUint32(secOffset + 16, rsrcSize, true);
  view.setUint32(secOffset + 20, rsrcFileOffset, true);

  const r = rsrcFileOffset;
  // Root dir: 2 ID entries (3, 14)
  view.setUint16(r + 14, 2, true);
  view.setUint32(r + 16, 3, true);
  view.setUint32(r + 20, 0x80000020, true);
  view.setUint32(r + 24, 14, true);
  view.setUint32(r + 28, 0x80000060, true);

  // Type 3 dir -> id 1
  view.setUint16(r + 0x20 + 14, 1, true);
  view.setUint32(r + 0x20 + 16, 1, true);
  view.setUint32(r + 0x20 + 20, 0x80000038, true);

  // Type 3 id 1 lang dir -> data entry 0x050
  view.setUint16(r + 0x38 + 14, 1, true);
  view.setUint32(r + 0x38 + 16, 0x0409, true);
  view.setUint32(r + 0x38 + 20, 0x0050, true);

  // Type 3 DataEntry
  view.setUint32(r + 0x50, rsrcRva + 0x100, true);
  view.setUint32(r + 0x54, iconPayload.byteLength, true);

  // Type 14 dir -> id 1
  view.setUint16(r + 0x60 + 14, 1, true);
  view.setUint32(r + 0x60 + 16, 1, true);
  view.setUint32(r + 0x60 + 20, 0x80000078, true);

  // Type 14 id 1 lang dir -> data entry 0x090
  view.setUint16(r + 0x78 + 14, 1, true);
  view.setUint32(r + 0x78 + 16, 0x0409, true);
  view.setUint32(r + 0x78 + 20, 0x0090, true);

  // Type 14 DataEntry
  view.setUint32(r + 0x90, rsrcRva + 0x0b0, true);
  view.setUint32(r + 0x94, 20, true);

  // GRPICONDIR (6 + 14 bytes)
  view.setUint16(r + 0xb0, 0, true);
  view.setUint16(r + 0xb2, 1, true);
  view.setUint16(r + 0xb4, 1, true);
  buf[r + 0xb6] = width >= 256 ? 0 : width;
  buf[r + 0xb7] = height >= 256 ? 0 : height;
  view.setUint16(r + 0xb6 + 4, 1, true); // wPlanes
  view.setUint16(r + 0xb6 + 6, bitCount, true);
  view.setUint32(r + 0xb6 + 8, iconPayload.byteLength, true);
  view.setUint16(r + 0xb6 + 12, 1, true); // nID = 1

  buf.set(iconPayload, r + 0x100);
  return buf;
}

test('extractIconFromPeBytes extracts 256x256 PNG RT_ICON from PE32+ executable', async () => {
  // Minimal fake PNG payload with valid 8-byte PNG signature + padding
  const pngPayload = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ...new Array(48).fill(0x2a),
  ]);
  const pe = buildMinimalPeWithGroupIcon({
    is64Bit: true,
    iconPayload: pngPayload,
    width: 256,
    height: 256,
    bitCount: 32,
  });

  const extracted = await extractIconFromPeBytes(pe);
  assert.ok(extracted);
  assert.equal(extracted.kind, 'png');
  assert.equal(extracted.width, 256);
  assert.equal(extracted.height, 256);
  assert.ok(extracted.dataUrl.startsWith('data:image/png;base64,'));
});

test('extractIconFromPeBytes extracts 32bpp DIB RT_ICON from PE32 executable and decodes RGBA pixels', async () => {
  // 2x2 32-bit BGRA DIB icon payload (40-byte BITMAPINFOHEADER + 16 bytes XOR + 8 bytes AND)
  const dib = new Uint8Array(40 + 16 + 8);
  const dv = new DataView(dib.buffer);
  dv.setUint32(0, 40, true); // biSize
  dv.setInt32(4, 2, true); // biWidth = 2
  dv.setInt32(8, 4, true); // biHeight = 4 (2 * 2)
  dv.setUint16(12, 1, true); // biPlanes
  dv.setUint16(14, 32, true); // biBitCount
  dv.setUint32(16, 0, true); // BI_RGB

  // Bottom row (row 1) -> red & green, top row (row 0) -> blue & white (BGRA)
  dib.set([0, 0, 255, 255, 0, 255, 0, 255], 40);
  dib.set([255, 0, 0, 255, 255, 255, 255, 128], 48);

  const pe = buildMinimalPeWithGroupIcon({
    is64Bit: false,
    iconPayload: dib,
    width: 32, // entry declares 32px icon
    height: 32,
    bitCount: 32,
  });

  const extracted = await extractIconFromPeBytes(pe);
  assert.ok(extracted);
  assert.equal(extracted.kind, 'ico');
  assert.ok(extracted.dataUrl.startsWith('data:image/x-icon;base64,'));
  assert.ok(extracted.dibBytes);

  const decoded = decodeDibIconPayloadToRgba(extracted.dibBytes);
  assert.ok(decoded);
  assert.equal(decoded.width, 2);
  assert.equal(decoded.height, 2);
  // Top-left pixel (src row 1 -> blue)
  assert.deepEqual(Array.from(decoded.rgba.slice(0, 4)), [0, 0, 255, 255]);
  // Bottom-left pixel (src row 0 -> red)
  assert.deepEqual(Array.from(decoded.rgba.slice(8, 12)), [255, 0, 0, 255]);
});

test('parseLnkBinary extracts target path, iconLocation, and name from Windows .lnk binary', () => {
  const targetStr = 'C:\\Program Files\\VideoLAN\\VLC\\vlc.exe\0';
  const nameStr = 'VLC Media Player';
  const iconStr = 'C:\\Program Files\\VideoLAN\\VLC\\vlc.exe';

  const targetUtf8 = Buffer.from(targetStr, 'utf8');
  const linkInfoHeaderSize = 28;
  const linkInfoSize = linkInfoHeaderSize + targetUtf8.length;

  const nameUtf16 = Buffer.from(nameStr, 'utf16le');
  const iconUtf16 = Buffer.from(iconStr, 'utf16le');

  const totalSize =
    76 + linkInfoSize + 2 + nameUtf16.length + 2 + iconUtf16.length + 4;
  const buf = new Uint8Array(totalSize);
  const view = new DataView(buf.buffer);

  // Header
  view.setUint32(0, 0x4c, true);
  view.setUint32(4, 0x00021401, true);
  // LinkFlags: HasLinkInfo (0x02) | HasName (0x04) | HasIconLocation (0x40) | IsUnicode (0x80)
  view.setUint32(0x14, 0x02 | 0x04 | 0x40 | 0x80, true);

  let pos = 76;
  // LinkInfo
  view.setUint32(pos, linkInfoSize, true);
  view.setUint32(pos + 4, linkInfoHeaderSize, true);
  view.setUint32(pos + 8, 0x01, true); // VolumeIDAndLocalBasePath
  view.setUint32(pos + 16, linkInfoHeaderSize, true); // LocalBasePathOffset
  buf.set(targetUtf8, pos + linkInfoHeaderSize);
  pos += linkInfoSize;

  // StringData: Name
  view.setUint16(pos, nameStr.length, true);
  buf.set(nameUtf16, pos + 2);
  pos += 2 + nameUtf16.length;

  // StringData: IconLocation
  view.setUint16(pos, iconStr.length, true);
  buf.set(iconUtf16, pos + 2);

  const parsed = parseLnkBinary(buf);
  assert.ok(parsed);
  assert.equal(parsed.targetPath, 'C:\\Program Files\\VideoLAN\\VLC\\vlc.exe');
  assert.equal(parsed.name, 'VLC Media Player');
  assert.equal(parsed.iconLocation, 'C:\\Program Files\\VideoLAN\\VLC\\vlc.exe');
});

test('parseUrlShortcutText extracts URL and IconFile from .url files', () => {
  const sample = [
    '[InternetShortcut]',
    'URL=https://discord.com/app',
    'IconIndex=0',
    'IconFile=https://discord.com/assets/icon.ico',
  ].join('\r\n');

  const parsed = parseUrlShortcutText(sample);
  assert.deepEqual(parsed, {
    url: 'https://discord.com/app',
    iconFile: 'https://discord.com/assets/icon.ico',
  });
});

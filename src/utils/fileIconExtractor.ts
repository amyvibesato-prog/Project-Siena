import { resolveDesktopFilePath } from './launchTarget';

export interface ExtractedIconPayload {
  kind: 'png' | 'ico';
  width: number;
  height: number;
  bitCount: number;
  bytes: Uint8Array;
  dataUrl: string;
  /** Raw DIB payload when kind === 'ico' for fallback pure-JS decoding */
  dibBytes?: Uint8Array;
}

export interface ParsedLnkInfo {
  targetPath: string | null;
  iconLocation: string | null;
  name: string | null;
  workingDir: string | null;
  relativePath: string | null;
}

export interface ParsedUrlShortcutInfo {
  url: string | null;
  iconFile: string | null;
}

export interface InspectedShortcutFile {
  originalFileName: string;
  extension: 'exe' | 'lnk' | 'url' | 'other';
  resolvedLaunchTarget: string;
  iconLocationHint: string | null;
  suggestedName: string | null;
  embeddedIcon: ExtractedIconPayload | null;
  urlShortcut: ParsedUrlShortcutInfo | null;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function hasPngSignature(bytes: Uint8Array): boolean {
  if (bytes.byteLength < PNG_SIGNATURE.length) return false;
  for (let i = 0; i < PNG_SIGNATURE.length; i += 1) {
    if (bytes[i] !== PNG_SIGNATURE[i]) return false;
  }
  return true;
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function wrapDibAsSingleIco(
  entryHeader12: Uint8Array,
  dibPayload: Uint8Array
): Uint8Array {
  const ico = new Uint8Array(6 + 16 + dibPayload.byteLength);
  const view = new DataView(ico.buffer);
  // ICONDIR
  view.setUint16(0, 0, true); // idReserved = 0
  view.setUint16(2, 1, true); // idType = 1 (icon)
  view.setUint16(4, 1, true); // idCount = 1
  // ICONDIRENTRY (copy first 12 bytes from GRPICONDIRENTRY)
  ico.set(entryHeader12.subarray(0, 12), 6);
  // Ensure accurate dwBytesInRes & dwImageOffset
  view.setUint32(6 + 8, dibPayload.byteLength, true);
  view.setUint32(6 + 12, 22, true); // 6 + 16
  ico.set(dibPayload, 22);
  return ico;
}

interface BinaryRangeReader {
  readonly byteLength: number;
  readRange: (offset: number, length: number) => Promise<Uint8Array>;
}

function createBlobReader(blob: Blob): BinaryRangeReader {
  return {
    byteLength: blob.size,
    async readRange(offset: number, length: number): Promise<Uint8Array> {
      if (offset < 0 || offset >= blob.size || length <= 0) {
        return new Uint8Array(0);
      }
      const end = Math.min(blob.size, offset + length);
      const buf = await blob.slice(offset, end).arrayBuffer();
      return new Uint8Array(buf);
    },
  };
}

function createBytesReader(bytes: Uint8Array): BinaryRangeReader {
  return {
    byteLength: bytes.byteLength,
    async readRange(offset: number, length: number): Promise<Uint8Array> {
      if (offset < 0 || offset >= bytes.byteLength || length <= 0) {
        return new Uint8Array(0);
      }
      const end = Math.min(bytes.byteLength, offset + length);
      return bytes.subarray(offset, end);
    },
  };
}

interface PeSection {
  virtualSize: number;
  virtualAddress: number;
  sizeOfRawData: number;
  pointerToRawData: number;
}

function rvaToFileOffset(rva: number, sections: PeSection[]): number | null {
  for (const sec of sections) {
    const span = Math.max(sec.virtualSize, sec.sizeOfRawData);
    if (rva >= sec.virtualAddress && rva < sec.virtualAddress + span) {
      const rel = rva - sec.virtualAddress;
      if (rel >= sec.sizeOfRawData && sec.sizeOfRawData > 0) {
        return null;
      }
      return sec.pointerToRawData + rel;
    }
  }
  return null;
}

interface ResourceDirEntry {
  nameOrId: number;
  isSubDir: boolean;
  offset: number;
}

async function readResourceDirEntries(
  reader: BinaryRangeReader,
  rsrcFileBase: number,
  dirRelOffset: number
): Promise<ResourceDirEntry[]> {
  const header = await reader.readRange(rsrcFileBase + dirRelOffset, 16);
  if (header.byteLength < 16) return [];
  const hv = new DataView(header.buffer, header.byteOffset, header.byteLength);
  const namedCount = hv.getUint16(12, true);
  const idCount = hv.getUint16(14, true);
  const total = Math.min(namedCount + idCount, 2048);
  if (total === 0) return [];

  const tableBytes = await reader.readRange(
    rsrcFileBase + dirRelOffset + 16,
    total * 8
  );
  const tv = new DataView(
    tableBytes.buffer,
    tableBytes.byteOffset,
    tableBytes.byteLength
  );
  const count = Math.floor(tableBytes.byteLength / 8);
  const entries: ResourceDirEntry[] = [];
  for (let i = 0; i < count; i += 1) {
    const nameOrId = tv.getUint32(i * 8, true);
    const offsetToData = tv.getUint32(i * 8 + 4, true);
    const isSubDir = (offsetToData & 0x80000000) !== 0;
    const offset = offsetToData & 0x7fffffff;
    entries.push({ nameOrId, isSubDir, offset });
  }
  return entries;
}

async function resolveFirstLanguageDataEntry(
  reader: BinaryRangeReader,
  rsrcFileBase: number,
  entry: ResourceDirEntry,
  sections: PeSection[]
): Promise<{ fileOffset: number; size: number } | null> {
  let targetEntry: ResourceDirEntry | undefined = entry;
  if (entry.isSubDir) {
    const langEntries = await readResourceDirEntries(
      reader,
      rsrcFileBase,
      entry.offset
    );
    targetEntry = langEntries.find((item) => !item.isSubDir) ?? langEntries[0];
    if (!targetEntry || targetEntry.isSubDir) {
      return null;
    }
  }

  const dataEntryBytes = await reader.readRange(
    rsrcFileBase + targetEntry.offset,
    16
  );
  if (dataEntryBytes.byteLength < 8) return null;
  const dv = new DataView(
    dataEntryBytes.buffer,
    dataEntryBytes.byteOffset,
    dataEntryBytes.byteLength
  );
  const dataRva = dv.getUint32(0, true);
  const size = dv.getUint32(4, true);
  const fileOffset = rvaToFileOffset(dataRva, sections);
  if (fileOffset === null || size === 0 || size > 16 * 1024 * 1024) {
    return null;
  }
  return { fileOffset, size };
}

async function extractBestIconFromReader(
  reader: BinaryRangeReader
): Promise<ExtractedIconPayload | null> {
  if (reader.byteLength < 64) {
    return null;
  }

  const head = await reader.readRange(0, Math.min(65536, reader.byteLength));
  if (head.byteLength < 64) {
    return null;
  }
  const hv = new DataView(head.buffer, head.byteOffset, head.byteLength);

  // DOS MZ signature
  if (hv.getUint16(0, true) !== 0x5a4d) {
    return null;
  }

  const eLfanew = hv.getUint32(0x3c, true);
  if (eLfanew < 0x40 || eLfanew + 24 > reader.byteLength) {
    return null;
  }

  let peArea = head;
  let peBase = eLfanew;
  if (eLfanew + 4096 > head.byteLength) {
    peArea = await reader.readRange(
      eLfanew,
      Math.min(16384, reader.byteLength - eLfanew)
    );
    peBase = 0;
  }
  if (peArea.byteLength - peBase < 24) {
    return null;
  }
  const pv = new DataView(peArea.buffer, peArea.byteOffset, peArea.byteLength);

  // "PE\0\0"
  if (pv.getUint32(peBase, true) !== 0x00004550) {
    return null;
  }

  const coffOffset = peBase + 4;
  const numberOfSections = pv.getUint16(coffOffset + 2, true);
  const sizeOfOptionalHeader = pv.getUint16(coffOffset + 16, true);
  const optOffset = coffOffset + 20;

  if (
    numberOfSections === 0 ||
    numberOfSections > 128 ||
    optOffset + sizeOfOptionalHeader + numberOfSections * 40 > peArea.byteLength
  ) {
    return null;
  }

  const magic = pv.getUint16(optOffset, true);
  let dataDirOffset = -1;
  let numberOfRvaAndSizes = 0;
  if (magic === 0x010b) {
    // PE32
    numberOfRvaAndSizes = pv.getUint32(optOffset + 92, true);
    dataDirOffset = optOffset + 96;
  } else if (magic === 0x020b) {
    // PE32+
    numberOfRvaAndSizes = pv.getUint32(optOffset + 108, true);
    dataDirOffset = optOffset + 112;
  } else {
    return null;
  }

  if (numberOfRvaAndSizes < 3) {
    return null;
  }

  const resourceRva = pv.getUint32(dataDirOffset + 16, true);
  const resourceSize = pv.getUint32(dataDirOffset + 20, true);
  if (resourceRva === 0 || resourceSize === 0) {
    return null;
  }

  const secStart = optOffset + sizeOfOptionalHeader;
  const sections: PeSection[] = [];
  for (let i = 0; i < numberOfSections; i += 1) {
    const off = secStart + i * 40;
    sections.push({
      virtualSize: pv.getUint32(off + 8, true),
      virtualAddress: pv.getUint32(off + 12, true),
      sizeOfRawData: pv.getUint32(off + 16, true),
      pointerToRawData: pv.getUint32(off + 20, true),
    });
  }

  const rsrcFileBase = rvaToFileOffset(resourceRva, sections);
  if (rsrcFileBase === null) {
    return null;
  }

  const rootTypes = await readResourceDirEntries(reader, rsrcFileBase, 0);
  const RT_ICON = 3;
  const RT_GROUP_ICON = 14;

  const groupTypeEntry = rootTypes.find(
    (item) => item.isSubDir && (item.nameOrId & 0x80000000) === 0 && item.nameOrId === RT_GROUP_ICON
  );
  const iconTypeEntry = rootTypes.find(
    (item) => item.isSubDir && (item.nameOrId & 0x80000000) === 0 && item.nameOrId === RT_ICON
  );

  if (!groupTypeEntry || !iconTypeEntry) {
    return null;
  }

  const [groupEntries, iconEntries] = await Promise.all([
    readResourceDirEntries(reader, rsrcFileBase, groupTypeEntry.offset),
    readResourceDirEntries(reader, rsrcFileBase, iconTypeEntry.offset),
  ]);

  if (groupEntries.length === 0 || iconEntries.length === 0) {
    return null;
  }

  // Index RT_ICON by numeric ID
  const iconById = new Map<number, ResourceDirEntry>();
  for (const entry of iconEntries) {
    if ((entry.nameOrId & 0x80000000) === 0) {
      iconById.set(entry.nameOrId & 0xffff, entry);
    }
  }

  // Inspect up to first 4 RT_GROUP_ICON entries (first group is typically primary app icon)
  let fallbackCandidate: ExtractedIconPayload | null = null;
  for (const groupEntry of groupEntries.slice(0, 4)) {
    const groupLoc = await resolveFirstLanguageDataEntry(
      reader,
      rsrcFileBase,
      groupEntry,
      sections
    );
    if (!groupLoc || groupLoc.size < 20 || groupLoc.size > 65536) {
      continue;
    }

    const grpBytes = await reader.readRange(groupLoc.fileOffset, groupLoc.size);
    if (grpBytes.byteLength < 6) continue;
    const gv = new DataView(
      grpBytes.buffer,
      grpBytes.byteOffset,
      grpBytes.byteLength
    );
    const idType = gv.getUint16(2, true);
    const idCount = gv.getUint16(4, true);
    if (idType !== 1 || idCount === 0) continue;

    interface RankedIconRef {
      width: number;
      height: number;
      bitCount: number;
      nID: number;
      header12: Uint8Array;
      score: number;
    }

    const candidates: RankedIconRef[] = [];
    const maxCount = Math.min(
      idCount,
      Math.floor((grpBytes.byteLength - 6) / 14)
    );
    for (let i = 0; i < maxCount; i += 1) {
      const off = 6 + i * 14;
      const rawW = grpBytes[off];
      const rawH = grpBytes[off + 1];
      const width = rawW === 0 ? 256 : rawW;
      const height = rawH === 0 ? 256 : rawH;
      const bitCount = gv.getUint16(off + 6, true) || 32;
      const bytesInRes = gv.getUint32(off + 8, true);
      const nID = gv.getUint16(off + 12, true);
      const score =
        width * height * (bitCount >= 32 ? 4 : bitCount >= 24 ? 2 : 1) +
        Math.min(bytesInRes, 250_000) / 1000;
      candidates.push({
        width,
        height,
        bitCount,
        nID,
        header12: grpBytes.subarray(off, off + 12),
        score,
      });
    }

    candidates.sort((a, b) => b.score - a.score);

    for (const ref of candidates) {
      const iconDirEntry = iconById.get(ref.nID);
      if (!iconDirEntry) continue;
      const iconLoc = await resolveFirstLanguageDataEntry(
        reader,
        rsrcFileBase,
        iconDirEntry,
        sections
      );
      if (!iconLoc || iconLoc.size < 40) continue;

      const payload = await reader.readRange(iconLoc.fileOffset, iconLoc.size);
      if (payload.byteLength < 40) continue;

      if (hasPngSignature(payload)) {
        const result: ExtractedIconPayload = {
          kind: 'png',
          width: ref.width,
          height: ref.height,
          bitCount: 32,
          bytes: payload,
          dataUrl: `data:image/png;base64,${bytesToBase64(payload)}`,
        };
        if (ref.width >= 32) {
          return result;
        }
        fallbackCandidate ??= result;
        continue;
      }

      // Check BITMAPINFOHEADER biSize >= 40
      const dv = new DataView(
        payload.buffer,
        payload.byteOffset,
        payload.byteLength
      );
      const biSize = dv.getUint32(0, true);
      if (biSize >= 40 && biSize <= payload.byteLength) {
        const icoBytes = wrapDibAsSingleIco(ref.header12, payload);
        const result: ExtractedIconPayload = {
          kind: 'ico',
          width: ref.width,
          height: ref.height,
          bitCount: ref.bitCount,
          bytes: icoBytes,
          dibBytes: payload,
          dataUrl: `data:image/x-icon;base64,${bytesToBase64(icoBytes)}`,
        };
        if (ref.width >= 32) {
          return result;
        }
        fallbackCandidate ??= result;
      }
    }
  }

  return fallbackCandidate;
}

export async function extractIconFromPeBytes(
  bytes: Uint8Array
): Promise<ExtractedIconPayload | null> {
  try {
    return await extractBestIconFromReader(createBytesReader(bytes));
  } catch {
    return null;
  }
}

export async function extractIconFromPeBlob(
  blob: Blob
): Promise<ExtractedIconPayload | null> {
  try {
    return await extractBestIconFromReader(createBlobReader(blob));
  } catch {
    return null;
  }
}

/**
 * Pure-JS fallback decoder for uncompressed Windows DIB/BMP payloads inside RT_ICON.
 * Handles 32bpp BGRA (with alpha or AND-mask), 24bpp BGR, 8bpp, 4bpp, and 1bpp.
 */
export function decodeDibIconPayloadToRgba(
  dibBytes: Uint8Array
): { width: number; height: number; rgba: Uint8ClampedArray } | null {
  if (dibBytes.byteLength < 40) {
    return null;
  }
  const view = new DataView(
    dibBytes.buffer,
    dibBytes.byteOffset,
    dibBytes.byteLength
  );
  const biSize = view.getUint32(0, true);
  if (biSize < 40 || biSize > dibBytes.byteLength) {
    return null;
  }

  const rawWidth = view.getInt32(4, true);
  const rawHeight = view.getInt32(8, true);
  const bitCount = view.getUint16(14, true);
  const compression = view.getUint32(16, true);
  const clrUsed = view.getUint32(32, true);

  if (rawWidth <= 0 || rawWidth > 512 || rawHeight === 0) {
    return null;
  }
  if (compression !== 0 && compression !== 3) {
    return null;
  }

  const topDown = rawHeight < 0;
  const absHeight = Math.abs(rawHeight);
  // In ICO files, biHeight stores XOR + AND mask combined height (= 2 * iconHeight)
  const height = Math.max(1, Math.floor(absHeight / 2));
  const width = rawWidth;
  if (height > 512) {
    return null;
  }

  let paletteCount = 0;
  if (bitCount <= 8) {
    paletteCount = clrUsed > 0 ? Math.min(clrUsed, 256) : 1 << bitCount;
  }

  const paletteOffset = biSize;
  const xorOffset = paletteOffset + paletteCount * 4;
  const xorStride = Math.floor((width * bitCount + 31) / 32) * 4;
  const xorByteLength = xorStride * height;
  if (xorOffset + xorByteLength > dibBytes.byteLength) {
    return null;
  }

  const andOffset = xorOffset + xorByteLength;
  const andStride = Math.floor((width + 31) / 32) * 4;
  const hasAndMask = andOffset + andStride * height <= dibBytes.byteLength;

  const rgba = new Uint8ClampedArray(width * height * 4);
  let hasAnyNonZeroAlpha = false;

  for (let row = 0; row < height; row += 1) {
    const srcRow = topDown ? row : height - 1 - row;
    const dstRowOffset = row * width * 4;
    const srcRowOffset = xorOffset + srcRow * xorStride;
    const andRowOffset = andOffset + srcRow * andStride;

    for (let col = 0; col < width; col += 1) {
      const dst = dstRowOffset + col * 4;
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 255;

      if (bitCount === 32) {
        const px = srcRowOffset + col * 4;
        b = dibBytes[px];
        g = dibBytes[px + 1];
        r = dibBytes[px + 2];
        a = dibBytes[px + 3];
        if (a !== 0) hasAnyNonZeroAlpha = true;
      } else if (bitCount === 24) {
        const px = srcRowOffset + col * 3;
        b = dibBytes[px];
        g = dibBytes[px + 1];
        r = dibBytes[px + 2];
      } else if (bitCount === 8) {
        const idx = dibBytes[srcRowOffset + col];
        const pal = paletteOffset + Math.min(idx, paletteCount - 1) * 4;
        b = dibBytes[pal];
        g = dibBytes[pal + 1];
        r = dibBytes[pal + 2];
      } else if (bitCount === 4) {
        const byteVal = dibBytes[srcRowOffset + (col >> 1)];
        const idx = col % 2 === 0 ? (byteVal >> 4) & 0x0f : byteVal & 0x0f;
        const pal = paletteOffset + Math.min(idx, paletteCount - 1) * 4;
        b = dibBytes[pal];
        g = dibBytes[pal + 1];
        r = dibBytes[pal + 2];
      } else if (bitCount === 1) {
        const byteVal = dibBytes[srcRowOffset + (col >> 3)];
        const bit = (byteVal >> (7 - (col & 7))) & 1;
        const pal = paletteOffset + Math.min(bit, paletteCount - 1) * 4;
        b = dibBytes[pal];
        g = dibBytes[pal + 1];
        r = dibBytes[pal + 2];
      } else {
        return null;
      }

      if (bitCount !== 32 && hasAndMask) {
        const maskByte = dibBytes[andRowOffset + (col >> 3)];
        const masked = ((maskByte >> (7 - (col & 7))) & 1) === 1;
        a = masked ? 0 : 255;
      }

      rgba[dst] = r;
      rgba[dst + 1] = g;
      rgba[dst + 2] = b;
      rgba[dst + 3] = a;
    }
  }

  // Older 32bpp icons sometimes leave alpha channel zeroed and rely on the AND mask
  if (bitCount === 32 && !hasAnyNonZeroAlpha && hasAndMask) {
    for (let row = 0; row < height; row += 1) {
      const srcRow = topDown ? row : height - 1 - row;
      const dstRowOffset = row * width * 4;
      const andRowOffset = andOffset + srcRow * andStride;
      for (let col = 0; col < width; col += 1) {
        const maskByte = dibBytes[andRowOffset + (col >> 3)];
        const masked = ((maskByte >> (7 - (col & 7))) & 1) === 1;
        rgba[dstRowOffset + col * 4 + 3] = masked ? 0 : 255;
      }
    }
  }

  return { width, height, rgba };
}

export function renderDibIconPayloadToPngDataUrl(
  dibBytes: Uint8Array
): string | null {
  if (typeof document === 'undefined') return null;
  const decoded = decodeDibIconPayloadToRgba(dibBytes);
  if (!decoded) return null;
  const canvas = document.createElement('canvas');
  canvas.width = decoded.width;
  canvas.height = decoded.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const imgData = ctx.createImageData(decoded.width, decoded.height);
  imgData.data.set(decoded.rgba);
  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}

function readNullTerminatedAscii(bytes: Uint8Array, offset: number, maxLen?: number): string {
  if (offset < 0 || offset >= bytes.byteLength) return '';
  const limit = maxLen
    ? Math.min(bytes.byteLength, offset + maxLen)
    : bytes.byteLength;
  let end = offset;
  while (end < limit && bytes[end] !== 0) {
    end += 1;
  }
  const decoder = new TextDecoder('utf-8', { fatal: false });
  return decoder.decode(bytes.subarray(offset, end)).replace(/\0/g, '').trim();
}

function readNullTerminatedUtf16(bytes: Uint8Array, offset: number, maxBytes?: number): string {
  if (offset < 0 || offset + 1 >= bytes.byteLength) return '';
  const limit = maxBytes
    ? Math.min(bytes.byteLength, offset + maxBytes)
    : bytes.byteLength;
  let end = offset;
  while (end + 1 < limit && (bytes[end] !== 0 || bytes[end + 1] !== 0)) {
    end += 2;
  }
  const decoder = new TextDecoder('utf-16le', { fatal: false });
  return decoder.decode(bytes.subarray(offset, end)).replace(/\0/g, '').trim();
}

/**
 * Parses a Windows Shell Link (.lnk) binary to recover its real target path,
 * icon location, working directory, and display name.
 */
export function parseLnkBinary(bytes: Uint8Array): ParsedLnkInfo | null {
  if (bytes.byteLength < 76) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // HeaderSize must be 0x4C (76)
  if (view.getUint32(0, true) !== 0x4c) return null;

  // Verify LinkCLSID first 4 bytes (00021401-...)
  if (view.getUint32(4, true) !== 0x00021401) return null;

  const linkFlags = view.getUint32(0x14, true);
  const hasLinkTargetIDList = (linkFlags & 0x01) !== 0;
  const hasLinkInfo = (linkFlags & 0x02) !== 0;
  const hasName = (linkFlags & 0x04) !== 0;
  const hasRelativePath = (linkFlags & 0x08) !== 0;
  const hasWorkingDir = (linkFlags & 0x10) !== 0;
  const hasArguments = (linkFlags & 0x20) !== 0;
  const hasIconLocation = (linkFlags & 0x40) !== 0;
  const isUnicode = (linkFlags & 0x80) !== 0;

  let cursor = 76;

  if (hasLinkTargetIDList) {
    if (cursor + 2 > bytes.byteLength) return null;
    const idListSize = view.getUint16(cursor, true);
    cursor += 2 + idListSize;
  }

  let localBasePath: string | null = null;
  if (hasLinkInfo && cursor + 16 <= bytes.byteLength) {
    const linkInfoSize = view.getUint32(cursor, true);
    if (linkInfoSize >= 16 && cursor + linkInfoSize <= bytes.byteLength) {
      const linkInfoHeaderSize = view.getUint32(cursor + 4, true);
      const linkInfoFlags = view.getUint32(cursor + 8, true);
      if ((linkInfoFlags & 0x01) !== 0) {
        let baseStr = '';
        if (linkInfoHeaderSize >= 0x24 && cursor + 32 <= bytes.byteLength) {
          const unicodeOff = view.getUint32(cursor + 28, true);
          if (unicodeOff > 0 && unicodeOff < linkInfoSize) {
            baseStr = readNullTerminatedUtf16(
              bytes,
              cursor + unicodeOff,
              linkInfoSize - unicodeOff
            );
          }
        }
        if (!baseStr) {
          const ansiOff = view.getUint32(cursor + 16, true);
          if (ansiOff > 0 && ansiOff < linkInfoSize) {
            baseStr = readNullTerminatedAscii(
              bytes,
              cursor + ansiOff,
              linkInfoSize - ansiOff
            );
          }
        }
        if (baseStr) {
          localBasePath = baseStr;
        }
      }
      cursor += linkInfoSize;
    }
  }

  const readStringData = (): string | null => {
    if (cursor + 2 > bytes.byteLength) return null;
    const charCount = view.getUint16(cursor, true);
    cursor += 2;
    if (charCount === 0) return '';
    const byteCount = isUnicode ? charCount * 2 : charCount;
    if (cursor + byteCount > bytes.byteLength) return null;
    const slice = bytes.subarray(cursor, cursor + byteCount);
    cursor += byteCount;
    const decoded = new TextDecoder(isUnicode ? 'utf-16le' : 'utf-8', {
      fatal: false,
    })
      .decode(slice)
      .replace(/\0/g, '')
      .trim();
    return decoded;
  };

  const name = hasName ? readStringData() || null : null;
  const relativePath = hasRelativePath ? readStringData() || null : null;
  const workingDir = hasWorkingDir ? readStringData() || null : null;
  if (hasArguments) {
    readStringData();
  }
  let iconLocation = hasIconLocation ? readStringData() || null : null;
  let envTargetPath: string | null = null;

  // ExtraData blocks
  while (cursor + 4 <= bytes.byteLength) {
    const blockSize = view.getUint32(cursor, true);
    if (blockSize < 4 || cursor + blockSize > bytes.byteLength) {
      break;
    }
    if (blockSize >= 8) {
      const signature = view.getUint32(cursor + 4, true);
      if (signature === 0xa0000007 || signature === 0xa0000001) {
        const unicodeStr =
          blockSize >= 788
            ? readNullTerminatedUtf16(bytes, cursor + 268, 520)
            : '';
        const ansiStr =
          blockSize >= 268
            ? readNullTerminatedAscii(bytes, cursor + 8, 260)
            : '';
        const val = unicodeStr || ansiStr;
        if (val) {
          if (signature === 0xa0000007) {
            iconLocation = val;
          } else {
            envTargetPath = val;
          }
        }
      }
    }
    cursor += blockSize;
  }

  const targetPath = localBasePath || envTargetPath || null;
  if (!targetPath && !iconLocation && !name && !relativePath && !workingDir) {
    return null;
  }

  return {
    targetPath,
    iconLocation,
    name,
    workingDir,
    relativePath,
  };
}

export function parseUrlShortcutText(text: string): ParsedUrlShortcutInfo | null {
  const lines = text.split(/\r?\n/);
  let url: string | null = null;
  let iconFile: string | null = null;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('[') || line.startsWith(';') || line.startsWith('#')) {
      continue;
    }
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim().toLowerCase();
    const val = line.slice(eqIndex + 1).trim();
    if (!val) continue;
    if (key === 'url' && !url) {
      url = val;
    } else if (key === 'iconfile' && !iconFile) {
      iconFile = val;
    }
  }
  if (!url && !iconFile) {
    return null;
  }
  return { url, iconFile };
}

function getFileExtension(name: string): 'exe' | 'lnk' | 'url' | 'other' {
  const lower = name.trim().toLowerCase();
  if (lower.endsWith('.exe')) return 'exe';
  if (lower.endsWith('.lnk')) return 'lnk';
  if (lower.endsWith('.url')) return 'url';
  return 'other';
}

export async function inspectShortcutOrExecutableFile(
  file: File
): Promise<InspectedShortcutFile> {
  const resolvedFilePath = resolveDesktopFilePath(file);
  const hasFullPath =
    resolvedFilePath.length > 0 && resolvedFilePath !== file.name.trim();
  const initialLaunchTarget = resolvedFilePath || file.name.trim();
  const ext = getFileExtension(initialLaunchTarget);

  if (ext === 'exe') {
    const embeddedIcon = await extractIconFromPeBlob(file);
    return {
      originalFileName: file.name,
      extension: 'exe',
      resolvedLaunchTarget: initialLaunchTarget,
      iconLocationHint: initialLaunchTarget,
      suggestedName: null,
      embeddedIcon,
      urlShortcut: null,
    };
  }

  if (ext === 'lnk') {
    try {
      const sliceSize = Math.min(file.size, 256 * 1024);
      const buf = await file.slice(0, sliceSize).arrayBuffer();
      const parsed = parseLnkBinary(new Uint8Array(buf));
      if (parsed) {
        const resolvedLaunchTarget =
          (hasFullPath ? resolvedFilePath : '') ||
          parsed.targetPath ||
          initialLaunchTarget;
        const iconLocationHint = parsed.iconLocation || parsed.targetPath || null;
        return {
          originalFileName: file.name,
          extension: 'lnk',
          resolvedLaunchTarget,
          iconLocationHint,
          suggestedName: parsed.name || null,
          embeddedIcon: null,
          urlShortcut: null,
        };
      }
    } catch {
      // Fall back to bare filename/path
    }
    return {
      originalFileName: file.name,
      extension: 'lnk',
      resolvedLaunchTarget: initialLaunchTarget,
      iconLocationHint: null,
      suggestedName: null,
      embeddedIcon: null,
      urlShortcut: null,
    };
  }

  if (ext === 'url') {
    try {
      const text = await file.slice(0, Math.min(file.size, 64 * 1024)).text();
      const parsedUrl = parseUrlShortcutText(text);
      return {
        originalFileName: file.name,
        extension: 'url',
        resolvedLaunchTarget: initialLaunchTarget || parsedUrl?.url || '',
        iconLocationHint: parsedUrl?.iconFile || parsedUrl?.url || null,
        suggestedName: null,
        embeddedIcon: null,
        urlShortcut: parsedUrl,
      };
    } catch {
      // Fall back
    }
  }

  return {
    originalFileName: file.name,
    extension: ext,
    resolvedLaunchTarget: initialLaunchTarget,
    iconLocationHint: null,
    suggestedName: null,
    embeddedIcon: null,
    urlShortcut: null,
  };
}

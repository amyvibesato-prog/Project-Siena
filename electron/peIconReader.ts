import { nativeImage } from 'electron';
import fs from 'fs';

interface RsrcDataEntry {
  dataRva: number;
  size: number;
}

interface ResourceLeaf {
  typeId: number;
  nameId: number;
  entry: RsrcDataEntry;
}

function readResourceDirectory(
  buf: Buffer,
  dirOffset: number,
  level: number,
  currentType: number,
  currentName: number,
  out: ResourceLeaf[]
): void {
  if (dirOffset < 0 || dirOffset + 16 > buf.length) return;
  const numNamed = buf.readUInt16LE(dirOffset + 12);
  const numId = buf.readUInt16LE(dirOffset + 14);
  const total = numNamed + numId;

  for (let i = 0; i < total; i += 1) {
    const entryOffset = dirOffset + 16 + i * 8;
    if (entryOffset + 8 > buf.length) break;
    const nameOrId = buf.readUInt32LE(entryOffset);
    const offsetToData = buf.readUInt32LE(entryOffset + 4);
    const id = (nameOrId & 0x80000000) !== 0 ? -1 : nameOrId;
    const isSubdir = (offsetToData & 0x80000000) !== 0;
    const targetOffset = offsetToData & 0x7fffffff;

    const nextType = level === 0 ? id : currentType;
    const nextName = level === 1 ? id : currentName;

    // Only descend into RT_ICON (3) and RT_GROUP_ICON (14) at root level
    if (level === 0 && nextType !== 3 && nextType !== 14) {
      continue;
    }

    if (isSubdir && level < 2) {
      readResourceDirectory(buf, targetOffset, level + 1, nextType, nextName, out);
    } else if (!isSubdir && targetOffset + 16 <= buf.length) {
      const dataRva = buf.readUInt32LE(targetOffset);
      const size = buf.readUInt32LE(targetOffset + 4);
      out.push({
        typeId: nextType,
        nameId: nextName,
        entry: { dataRva, size },
      });
    }
  }
}

function wrapSingleIconAsIcoBuffer(
  width: number,
  height: number,
  bitCount: number,
  payload: Buffer
): Buffer {
  const header = Buffer.alloc(22);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // ICO type
  header.writeUInt16LE(1, 4); // 1 image
  header.writeUInt8(width >= 256 ? 0 : width, 6);
  header.writeUInt8(height >= 256 ? 0 : height, 7);
  header.writeUInt8(0, 8); // palette
  header.writeUInt8(0, 9); // reserved
  header.writeUInt16LE(1, 10); // planes
  header.writeUInt16LE(bitCount || 32, 12);
  header.writeUInt32LE(payload.length, 14);
  header.writeUInt32LE(22, 18); // offset to image data
  return Buffer.concat([header, payload]);
}

/**
 * Reads ONLY the PE header + `.rsrc` section from disk (works on 200MB+ Electron EXEs
 * in a few milliseconds without loading the full binary into RAM) and returns a crisp
 * up-to-256x256 PNG Data URL.
 */
export function extractBestPeIconDataUrlFromDisk(
  pePath: string,
  iconIndex: number = 0
): string | null {
  let fd: number | null = null;
  try {
    fd = fs.openSync(pePath, 'r');
    const stat = fs.fstatSync(fd);
    if (!stat.isFile() || stat.size < 256) return null;

    const headerSize = Math.min(65536, stat.size);
    const headerBuf = Buffer.alloc(headerSize);
    fs.readSync(fd, headerBuf, 0, headerSize, 0);

    // Check MZ signature
    if (headerBuf.readUInt16LE(0) !== 0x5a4d) return null;
    const peOffset = headerBuf.readUInt32LE(0x3c);
    if (peOffset + 24 > headerSize) return null;
    if (headerBuf.readUInt32LE(peOffset) !== 0x00004550) return null; // "PE\0\0"

    const numberOfSections = headerBuf.readUInt16LE(peOffset + 6);
    const sizeOfOptionalHeader = headerBuf.readUInt16LE(peOffset + 20);
    const optionalOffset = peOffset + 24;
    const magic = headerBuf.readUInt16LE(optionalOffset);
    const dataDirStart = magic === 0x20b ? optionalOffset + 112 : optionalOffset + 96;
    if (dataDirStart + 24 > headerSize) return null;

    // Resource Data Directory is index 2
    const rsrcRva = headerBuf.readUInt32LE(dataDirStart + 16);
    const rsrcDirSize = headerBuf.readUInt32LE(dataDirStart + 20);
    if (!rsrcRva || !rsrcDirSize) return null;

    const sectionTableOffset = optionalOffset + sizeOfOptionalHeader;
    let rsrcSection: {
      virtualAddress: number;
      rawPtr: number;
      rawSize: number;
    } | null = null;

    for (let i = 0; i < numberOfSections; i += 1) {
      const secOff = sectionTableOffset + i * 40;
      if (secOff + 40 > headerSize) break;
      const virtualSize = headerBuf.readUInt32LE(secOff + 8);
      const virtualAddress = headerBuf.readUInt32LE(secOff + 12);
      const rawSize = headerBuf.readUInt32LE(secOff + 16);
      const rawPtr = headerBuf.readUInt32LE(secOff + 20);
      const span = Math.max(virtualSize, rawSize);
      if (rsrcRva >= virtualAddress && rsrcRva < virtualAddress + span) {
        rsrcSection = { virtualAddress, rawPtr, rawSize };
        break;
      }
    }

    if (!rsrcSection || rsrcSection.rawSize === 0 || rsrcSection.rawSize > 64 * 1024 * 1024) {
      return null;
    }

    const rsrcBuf = Buffer.alloc(rsrcSection.rawSize);
    fs.readSync(fd, rsrcBuf, 0, rsrcSection.rawSize, rsrcSection.rawPtr);

    const rootOffset = rsrcRva - rsrcSection.virtualAddress;
    const leaves: ResourceLeaf[] = [];
    readResourceDirectory(rsrcBuf, rootOffset, 0, 0, 0, leaves);

    const iconMap = new Map<number, RsrcDataEntry>();
    const groupLeaves: ResourceLeaf[] = [];
    for (const leaf of leaves) {
      if (leaf.typeId === 3 && leaf.nameId >= 0) {
        iconMap.set(leaf.nameId, leaf.entry);
      } else if (leaf.typeId === 14) {
        groupLeaves.push(leaf);
      }
    }

    if (groupLeaves.length === 0) return null;
    const targetGroupIndex =
      iconIndex >= 0 && iconIndex < groupLeaves.length ? iconIndex : 0;
    const groupLeaf = groupLeaves[targetGroupIndex];
    const groupOffset = groupLeaf.entry.dataRva - rsrcSection.virtualAddress;
    if (groupOffset < 0 || groupOffset + 6 > rsrcBuf.length) return null;

    const iconCount = rsrcBuf.readUInt16LE(groupOffset + 4);
    let bestPng: { score: number; data: Buffer } | null = null;
    let bestFallback: {
      score: number;
      width: number;
      height: number;
      bitCount: number;
      data: Buffer;
    } | null = null;

    for (let i = 0; i < iconCount; i += 1) {
      const itemOff = groupOffset + 6 + i * 14;
      if (itemOff + 14 > rsrcBuf.length) break;
      const rawW = rsrcBuf.readUInt8(itemOff);
      const rawH = rsrcBuf.readUInt8(itemOff + 1);
      const bitCount = rsrcBuf.readUInt16LE(itemOff + 6);
      const resourceId = rsrcBuf.readUInt16LE(itemOff + 12);
      const width = rawW === 0 ? 256 : rawW;
      const height = rawH === 0 ? 256 : rawH;

      const iconEntry = iconMap.get(resourceId);
      if (!iconEntry || iconEntry.size < 16) continue;
      const iconOffset = iconEntry.dataRva - rsrcSection.virtualAddress;
      if (iconOffset < 0 || iconOffset + iconEntry.size > rsrcBuf.length) continue;

      const payload = rsrcBuf.subarray(iconOffset, iconOffset + iconEntry.size);
      const isPng =
        payload[0] === 0x89 &&
        payload[1] === 0x50 &&
        payload[2] === 0x4e &&
        payload[3] === 0x47;
      const score = Math.max(width, height) * 100 + bitCount;

      if (isPng) {
        if (!bestPng || score > bestPng.score) {
          bestPng = { score, data: payload };
        }
      } else if (!bestFallback || score > bestFallback.score) {
        bestFallback = { score, width, height, bitCount, data: payload };
      }
    }

    if (bestPng) {
      return `data:image/png;base64,${bestPng.data.toString('base64')}`;
    }

    if (bestFallback) {
      const icoBuf = wrapSingleIconAsIcoBuffer(
        bestFallback.width,
        bestFallback.height,
        bestFallback.bitCount,
        bestFallback.data
      );
      const img = nativeImage.createFromBuffer(icoBuf);
      if (!img.isEmpty()) {
        return img.toDataURL();
      }
    }

    return null;
  } catch {
    return null;
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // Ignore
      }
    }
  }
}

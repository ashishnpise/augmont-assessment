import fs from 'node:fs';
import { PassThrough } from 'node:stream';
import zlib from 'node:zlib';

// Standard IEEE 802.3 CRC32 lookup table
const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC32_TABLE[i] = c >>> 0;
}

function crc32(buffer: Buffer, previous = 0): number {
  let crc = (previous ^ 0xffffffff) >>> 0;
  for (let i = 0; i < buffer.length; i++) {
    crc = CRC32_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function escapeXml(value: unknown): string {
  const str = String(value ?? '');
  // Strip invalid XML 1.0 control characters (keep \t, \n, \r)
  const sanitized = str.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
  return sanitized
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function unescapeXml(str: string): string {
  return str
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&');
}

function colIndexToLetter(index: number): string {
  let result = '';
  let n = index + 1;
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function colLetterToIndex(letters: string): number {
  let index = 0;
  for (let i = 0; i < letters.length; i++) {
    index = index * 26 + (letters.charCodeAt(i) - 64);
  }
  return index - 1;
}

function getDosDateTime(date = new Date()): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, date.getFullYear());
  const dosTime =
    ((date.getHours() & 0x1f) << 11) |
    ((date.getMinutes() & 0x3f) << 5) |
    ((date.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((year - 1980) & 0x7f) << 9) |
    (((date.getMonth() + 1) & 0x0f) << 5) |
    (date.getDate() & 0x1f);
  return { dosTime, dosDate };
}

interface ZipEntryMeta {
  nameBuf: Buffer;
  crc: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
  method: number;
  flags: number;
  dosTime: number;
  dosDate: number;
}

const CONTENT_TYPES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

const ROOT_RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

const WORKBOOK_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Products" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

const WORKBOOK_RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/></font>
  </fonts>
  <fills count="2">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
  </fills>
  <borders count="1">
    <border><left/><right/><top/><bottom/><diagonal/></border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
  </cellXfs>
</styleSheet>`;

export interface XlsxCell {
  value: string | number | null | undefined;
  type?: 'string' | 'number';
  styleIndex?: number;
}

/**
 * Zero-RAM-buffering streaming XLSX generator built on Node.js native zlib.
 * Streams worksheet XML rows directly through DEFLATE into a ZIP PassThrough stream
 * using Data Descriptors (flag 0x0008) and inlineStr cells.
 */
export class StreamingXlsxWriter {
  public readonly stream = new PassThrough();
  private readonly entries: ZipEntryMeta[] = [];
  private offset = 0;
  private rowIndex = 0;
  private sheetStarted = false;
  private sheetEnded = false;
  private sheetMeta: ZipEntryMeta | null = null;
  private sheetDeflate: zlib.DeflateRaw | null = null;
  private sheetFlushPromise: Promise<void> | null = null;
  private readonly dosDateTime = getDosDateTime();

  private writeOutput(buf: Buffer): void {
    this.stream.write(buf);
    this.offset += buf.length;
  }

  private writeStaticEntry(fileName: string, content: string): void {
    const nameBuf = Buffer.from(fileName, 'utf8');
    const rawBuf = Buffer.from(content, 'utf8');
    const compressedBuf = zlib.deflateRawSync(rawBuf);
    const crc = crc32(rawBuf);
    const localHeaderOffset = this.offset;

    const header = Buffer.alloc(30 + nameBuf.length);
    header.writeUInt32LE(0x04034b50, 0); // Local file header signature
    header.writeUInt16LE(20, 4); // Version needed to extract (2.0)
    header.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    header.writeUInt16LE(8, 8); // Compression: DEFLATE
    header.writeUInt16LE(this.dosDateTime.dosTime, 10);
    header.writeUInt16LE(this.dosDateTime.dosDate, 12);
    header.writeUInt32LE(crc, 14);
    header.writeUInt32LE(compressedBuf.length, 18);
    header.writeUInt32LE(rawBuf.length, 22);
    header.writeUInt16LE(nameBuf.length, 26);
    header.writeUInt16LE(0, 28); // Extra field length
    nameBuf.copy(header, 30);

    this.writeOutput(header);
    this.writeOutput(compressedBuf);

    this.entries.push({
      nameBuf,
      crc,
      compressedSize: compressedBuf.length,
      uncompressedSize: rawBuf.length,
      localHeaderOffset,
      method: 8,
      flags: 0x0800,
      dosTime: this.dosDateTime.dosTime,
      dosDate: this.dosDateTime.dosDate,
    });
  }

  private ensureSheetStarted(): void {
    if (this.sheetStarted) return;
    this.sheetStarted = true;

    // Emit static OpenXML boilerplate entries first
    this.writeStaticEntry('[Content_Types].xml', CONTENT_TYPES_XML);
    this.writeStaticEntry('_rels/.rels', ROOT_RELS_XML);
    this.writeStaticEntry('xl/workbook.xml', WORKBOOK_XML);
    this.writeStaticEntry('xl/_rels/workbook.xml.rels', WORKBOOK_RELS_XML);
    this.writeStaticEntry('xl/styles.xml', STYLES_XML);

    // Emit streaming local file header for xl/worksheets/sheet1.xml with Data Descriptor (bit 3)
    const nameBuf = Buffer.from('xl/worksheets/sheet1.xml', 'utf8');
    const localHeaderOffset = this.offset;
    const flags = 0x0008 | 0x0800; // Data descriptor + UTF-8

    const header = Buffer.alloc(30 + nameBuf.length);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(flags, 6);
    header.writeUInt16LE(8, 8); // DEFLATE
    header.writeUInt16LE(this.dosDateTime.dosTime, 10);
    header.writeUInt16LE(this.dosDateTime.dosDate, 12);
    header.writeUInt32LE(0, 14); // CRC deferred to data descriptor
    header.writeUInt32LE(0, 18); // Compressed size deferred
    header.writeUInt32LE(0, 22); // Uncompressed size deferred
    header.writeUInt16LE(nameBuf.length, 26);
    header.writeUInt16LE(0, 28);
    nameBuf.copy(header, 30);

    this.writeOutput(header);

    const meta: ZipEntryMeta = {
      nameBuf,
      crc: 0,
      compressedSize: 0,
      uncompressedSize: 0,
      localHeaderOffset,
      method: 8,
      flags,
      dosTime: this.dosDateTime.dosTime,
      dosDate: this.dosDateTime.dosDate,
    };
    this.sheetMeta = meta;

    const deflate = zlib.createDeflateRaw({ level: zlib.constants.Z_BEST_SPEED });
    this.sheetDeflate = deflate;

    this.sheetFlushPromise = new Promise<void>((resolve, reject) => {
      deflate.on('data', (chunk: Buffer) => {
        meta.compressedSize += chunk.length;
        this.writeOutput(chunk);
      });
      deflate.on('end', () => resolve());
      deflate.on('error', (err) => reject(err));
    });

    this.writeSheetChunk(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">\n' +
        '<cols>' +
        '<col min="1" max="1" width="26" customWidth="1"/>' +
        '<col min="2" max="2" width="38" customWidth="1"/>' +
        '<col min="3" max="3" width="16" customWidth="1"/>' +
        '<col min="4" max="4" width="40" customWidth="1"/>' +
        '<col min="5" max="5" width="26" customWidth="1"/>' +
        '</cols>\n' +
        '<sheetData>\n'
    );
  }

  private writeSheetChunk(text: string): boolean {
    if (!this.sheetDeflate || !this.sheetMeta) return true;
    const buf = Buffer.from(text, 'utf8');
    this.sheetMeta.crc = crc32(buf, this.sheetMeta.crc);
    this.sheetMeta.uncompressedSize += buf.length;
    return this.sheetDeflate.write(buf);
  }

  public writeRow(cells: XlsxCell[]): boolean {
    this.ensureSheetStarted();
    this.rowIndex++;
    const r = this.rowIndex;

    let rowXml = `<row r="${r}">`;
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      const ref = `${colIndexToLetter(i)}${r}`;
      const styleAttr = cell.styleIndex ? ` s="${cell.styleIndex}"` : '';

      if (cell.value === null || cell.value === undefined) {
        rowXml += `<c r="${ref}"${styleAttr} t="inlineStr"><is><t></t></is></c>`;
      } else if (cell.type === 'number') {
        const num = typeof cell.value === 'number' ? cell.value : Number(cell.value);
        if (Number.isFinite(num)) {
          rowXml += `<c r="${ref}"${styleAttr} t="n"><v>${num}</v></c>`;
        } else {
          rowXml += `<c r="${ref}"${styleAttr} t="inlineStr"><is><t>${escapeXml(cell.value)}</t></is></c>`;
        }
      } else {
        rowXml += `<c r="${ref}"${styleAttr} t="inlineStr"><is><t xml:space="preserve">${escapeXml(cell.value)}</t></is></c>`;
      }
    }
    rowXml += '</row>\n';

    const deflateReady = this.writeSheetChunk(rowXml);
    return deflateReady && !this.stream.writableNeedDrain;
  }

  public onceDrain(cb: () => void): void {
    const waitDeflate = !!this.sheetDeflate?.writableNeedDrain;
    const waitOutput = this.stream.writableNeedDrain;
    if (!waitDeflate && !waitOutput) {
      cb();
      return;
    }

    let pending = (waitDeflate ? 1 : 0) + (waitOutput ? 1 : 0);
    const done = () => {
      pending--;
      if (pending <= 0) {
        cb();
      }
    };

    if (waitDeflate && this.sheetDeflate) {
      this.sheetDeflate.once('drain', done);
    }
    if (waitOutput) {
      this.stream.once('drain', done);
    }
  }

  public async finalize(): Promise<void> {
    if (this.sheetEnded) return;
    this.sheetEnded = true;
    this.ensureSheetStarted();

    this.writeSheetChunk('</sheetData>\n</worksheet>');
    this.sheetDeflate!.end();
    await this.sheetFlushPromise;

    const meta = this.sheetMeta!;

    // Write ZIP Data Descriptor (signature + crc + compressedSize + uncompressedSize)
    const dd = Buffer.alloc(16);
    dd.writeUInt32LE(0x08074b50, 0);
    dd.writeUInt32LE(meta.crc >>> 0, 4);
    dd.writeUInt32LE(meta.compressedSize >>> 0, 8);
    dd.writeUInt32LE(meta.uncompressedSize >>> 0, 12);
    this.writeOutput(dd);

    this.entries.push(meta);

    // Write Central Directory
    const cdOffset = this.offset;
    for (const entry of this.entries) {
      const cd = Buffer.alloc(46 + entry.nameBuf.length);
      cd.writeUInt32LE(0x02014b50, 0); // Central directory signature
      cd.writeUInt16LE(20, 4); // Version made by
      cd.writeUInt16LE(20, 6); // Version needed
      cd.writeUInt16LE(entry.flags, 8);
      cd.writeUInt16LE(entry.method, 10);
      cd.writeUInt16LE(entry.dosTime, 12);
      cd.writeUInt16LE(entry.dosDate, 14);
      cd.writeUInt32LE(entry.crc >>> 0, 16);
      cd.writeUInt32LE(entry.compressedSize >>> 0, 20);
      cd.writeUInt32LE(entry.uncompressedSize >>> 0, 24);
      cd.writeUInt16LE(entry.nameBuf.length, 28);
      cd.writeUInt16LE(0, 30); // Extra length
      cd.writeUInt16LE(0, 32); // Comment length
      cd.writeUInt16LE(0, 34); // Disk number start
      cd.writeUInt16LE(0, 36); // Internal file attributes
      cd.writeUInt32LE(0, 38); // External file attributes
      cd.writeUInt32LE(entry.localHeaderOffset >>> 0, 42);
      entry.nameBuf.copy(cd, 46);
      this.writeOutput(cd);
    }

    const cdSize = this.offset - cdOffset;

    // Write End of Central Directory (EOCD)
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(0, 4); // Disk number
    eocd.writeUInt16LE(0, 6); // Disk with CD
    eocd.writeUInt16LE(this.entries.length, 8);
    eocd.writeUInt16LE(this.entries.length, 10);
    eocd.writeUInt32LE(cdSize >>> 0, 12);
    eocd.writeUInt32LE(cdOffset >>> 0, 16);
    eocd.writeUInt16LE(0, 20); // Comment length
    this.writeOutput(eocd);

    this.stream.end();
  }

  public abort(err?: Error): void {
    if (this.sheetDeflate && !this.sheetDeflate.destroyed) {
      this.sheetDeflate.destroy(err);
    }
    if (err) {
      this.stream.destroy(err);
    } else if (!this.stream.destroyed) {
      this.stream.destroy();
    }
  }
}

/**
 * Extracts entries from a ZIP buffer via its Central Directory.
 */
function readZipEntries(zipBuffer: Buffer): Map<string, Buffer> {
  // Find End of Central Directory (EOCD) signature 0x06054b50 searching from end
  const minOffset = Math.max(0, zipBuffer.length - 65557);
  let eocdOffset = -1;
  for (let i = zipBuffer.length - 22; i >= minOffset; i--) {
    if (zipBuffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset === -1) {
    throw new Error('Invalid XLSX file: ZIP End of Central Directory not found');
  }

  const totalEntries = zipBuffer.readUInt16LE(eocdOffset + 10);
  const cdOffset = zipBuffer.readUInt32LE(eocdOffset + 16);

  const entries = new Map<string, Buffer>();
  let cursor = cdOffset;

  for (let i = 0; i < totalEntries; i++) {
    if (cursor + 46 > zipBuffer.length || zipBuffer.readUInt32LE(cursor) !== 0x02014b50) {
      throw new Error('Invalid XLSX file: corrupted ZIP Central Directory');
    }

    const method = zipBuffer.readUInt16LE(cursor + 10);
    const compressedSize = zipBuffer.readUInt32LE(cursor + 20);
    const nameLen = zipBuffer.readUInt16LE(cursor + 28);
    const extraLen = zipBuffer.readUInt16LE(cursor + 30);
    const commentLen = zipBuffer.readUInt16LE(cursor + 32);
    const localHeaderOffset = zipBuffer.readUInt32LE(cursor + 42);

    const fileName = zipBuffer.toString('utf8', cursor + 46, cursor + 46 + nameLen);
    cursor += 46 + nameLen + extraLen + commentLen;

    if (fileName.endsWith('/')) continue;

    if (
      localHeaderOffset + 30 > zipBuffer.length ||
      zipBuffer.readUInt32LE(localHeaderOffset) !== 0x04034b50
    ) {
      throw new Error(`Invalid XLSX file: bad local header for ${fileName}`);
    }

    const localNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const compressedData = zipBuffer.subarray(dataStart, dataStart + compressedSize);

    if (method === 0) {
      entries.set(fileName, compressedData);
    } else if (method === 8) {
      entries.set(fileName, zlib.inflateRawSync(compressedData));
    } else {
      throw new Error(`Unsupported ZIP compression method (${method}) in XLSX file`);
    }
  }

  return entries;
}

function parseSharedStrings(xml: string): string[] {
  const strings: string[] = [];
  const siRegex = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/g;

  let siMatch: RegExpExecArray | null;
  while ((siMatch = siRegex.exec(xml)) !== null) {
    const siBody = siMatch[1];
    let combined = '';
    let tMatch: RegExpExecArray | null;
    tRegex.lastIndex = 0;
    while ((tMatch = tRegex.exec(siBody)) !== null) {
      combined += unescapeXml(tMatch[1]);
    }
    strings.push(combined);
  }

  return strings;
}

function resolveFirstWorksheetPath(entries: Map<string, Buffer>): string {
  const workbookBuf = entries.get('xl/workbook.xml');
  const relsBuf = entries.get('xl/_rels/workbook.xml.rels');

  if (workbookBuf && relsBuf) {
    const workbookXml = workbookBuf.toString('utf8');
    const relsXml = relsBuf.toString('utf8');
    const sheetMatch = /<sheet\b[^>]*\br:id="([^"]+)"/i.exec(workbookXml);
    if (sheetMatch) {
      const rId = sheetMatch[1];
      const relRegex = new RegExp(`<Relationship\\b[^>]*\\bId="${rId}"[^>]*\\bTarget="([^"]+)"`, 'i');
      const relMatch = relRegex.exec(relsXml);
      if (relMatch) {
        const target = relMatch[1].replace(/^\/+/, '');
        const resolved = target.startsWith('xl/') ? target : `xl/${target}`;
        if (entries.has(resolved)) {
          return resolved;
        }
      }
    }
  }

  if (entries.has('xl/worksheets/sheet1.xml')) {
    return 'xl/worksheets/sheet1.xml';
  }

  for (const key of entries.keys()) {
    if (/^xl\/worksheets\/sheet\d+\.xml$/i.test(key)) {
      return key;
    }
  }

  throw new Error('Invalid XLSX file: no worksheet XML found');
}

function parseWorksheetMatrix(sheetXml: string, sharedStrings: string[]): string[][] {
  const rows: string[][] = [];
  const rowRegex = /<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g;
  const cellRegex = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;

  let rowMatch: RegExpExecArray | null;
  while ((rowMatch = rowRegex.exec(sheetXml)) !== null) {
    const rowBody = rowMatch[1];
    if (!rowBody) continue;
    const rowValues: string[] = [];
    let fallbackColIdx = 0;

    cellRegex.lastIndex = 0;
    let cellMatch: RegExpExecArray | null;
    while ((cellMatch = cellRegex.exec(rowBody)) !== null) {
      const attrs = cellMatch[1];
      const cellBody = cellMatch[2];

      const refMatch = /\br="([A-Z]+)\d+"/i.exec(attrs);
      const colIdx = refMatch ? colLetterToIndex(refMatch[1].toUpperCase()) : fallbackColIdx;
      fallbackColIdx = colIdx + 1;

      if (!cellBody) {
        while (rowValues.length <= colIdx) {
          rowValues.push('');
        }
        continue;
      }

      const typeMatch = /\bt="([^"]+)"/.exec(attrs);
      const cellType = typeMatch ? typeMatch[1] : '';

      let value = '';
      if (cellType === 'inlineStr') {
        const tRegex = /<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g;
        let tMatch: RegExpExecArray | null;
        while ((tMatch = tRegex.exec(cellBody)) !== null) {
          if (tMatch[1]) {
            value += unescapeXml(tMatch[1]);
          }
        }
      } else {
        const vMatch = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(cellBody);
        const rawVal = vMatch ? unescapeXml(vMatch[1]) : '';
        if (cellType === 's') {
          const idx = parseInt(rawVal, 10);
          value = Number.isInteger(idx) && idx >= 0 && idx < sharedStrings.length ? sharedStrings[idx] : '';
        } else if (cellType === 'b') {
          value = rawVal === '1' ? 'TRUE' : 'FALSE';
        } else {
          value = rawVal;
        }
      }

      while (rowValues.length <= colIdx) {
        rowValues.push('');
      }
      rowValues[colIdx] = value.trim();
    }

    if (rowValues.some((v) => v !== '')) {
      rows.push(rowValues);
    }
  }

  return rows;
}

/**
 * Parses an XLSX file into an array of header-keyed string records
 * compatible with BulkUploadWorker's CSV row format.
 */
export async function parseXlsxRows(filePath: string): Promise<Array<Record<string, string>>> {
  const zipBuffer = await fs.promises.readFile(filePath);
  const entries = readZipEntries(zipBuffer);

  const sharedStringsBuf = entries.get('xl/sharedStrings.xml');
  const sharedStrings = sharedStringsBuf ? parseSharedStrings(sharedStringsBuf.toString('utf8')) : [];

  const sheetPath = resolveFirstWorksheetPath(entries);
  const sheetXml = entries.get(sheetPath)!.toString('utf8');

  const matrix = parseWorksheetMatrix(sheetXml, sharedStrings);
  if (matrix.length < 2) {
    return [];
  }

  const headers = matrix[0].map((h) => h.trim());
  const records: Array<Record<string, string>> = [];

  for (let i = 1; i < matrix.length; i++) {
    const rowArr = matrix[i];
    const record: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      const header = headers[c];
      if (header) {
        record[header] = (rowArr[c] ?? '').trim();
      }
    }
    records.push(record);
  }

  return records;
}

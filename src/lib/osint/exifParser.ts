/**
 * Parser EXIF próprio (sem dependência), inspirado na função de metadados
 * de imagem do X-osint (GPL-3.0) — reimplementado do zero em TypeScript.
 * Roda 100% no cliente: a imagem nunca sai do navegador.
 *
 * Suporta: JPEG (APP1/Exif + dimensões do SOF), PNG (IHDR, tEXt/iTXt e
 * chunk eXIf) e TIFF direto. Estrutura TIFF: IFD0, ExifIFD e GPSIFD.
 */

export interface ExifResult {
  format: 'jpeg' | 'png' | 'tiff' | 'desconhecido';
  hasExif: boolean;
  width?: number;
  height?: number;
  make?: string;
  model?: string;
  software?: string;
  dateTimeOriginal?: string;
  dateTime?: string;
  latitude?: number;
  longitude?: number;
  altitude?: number;
  gpsDateTime?: string;
  textChunks?: Record<string, string>;
}

const TYPE_SIZES: Record<number, number> = {
  1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8,
};

class TiffReader {
  private view: DataView;
  private little: boolean;
  readonly ok: boolean;

  constructor(private bytes: Uint8Array, private base: number) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const b0 = bytes[base];
    const b1 = bytes[base + 1];
    this.little = b0 === 0x49 && b1 === 0x49; // "II"
    const big = b0 === 0x4d && b1 === 0x4d; // "MM"
    this.ok = (this.little || big) && this.u16(base + 2) === 42;
  }

  private inRange(off: number, len: number): boolean {
    return off >= this.base && off + len <= this.bytes.length;
  }
  u16(off: number): number {
    return this.inRange(off, 2) ? this.view.getUint16(off, this.little) : 0;
  }
  u32(off: number): number {
    return this.inRange(off, 4) ? this.view.getUint32(off, this.little) : 0;
  }
  i32(off: number): number {
    return this.inRange(off, 4) ? this.view.getInt32(off, this.little) : 0;
  }

  firstIfdOffset(): number {
    return this.base + this.u32(this.base + 4);
  }

  /** Lê um IFD e devolve tag -> valor bruto decodificado (string, número ou números). */
  readIfd(ifdOff: number): Map<number, string | number | number[]> {
    const out = new Map<number, string | number | number[]>();
    if (!this.inRange(ifdOff, 2)) return out;
    const count = Math.min(this.u16(ifdOff), 512);
    for (let i = 0; i < count; i++) {
      const entry = ifdOff + 2 + i * 12;
      if (!this.inRange(entry, 12)) break;
      const tag = this.u16(entry);
      const type = this.u16(entry + 2);
      const n = this.u32(entry + 4);
      const size = (TYPE_SIZES[type] ?? 1) * n;
      if (n === 0 || size > 1_000_000) continue;
      const valueOff = size <= 4 ? entry + 8 : this.base + this.u32(entry + 8);
      if (!this.inRange(valueOff, Math.min(size, 4))) continue;

      if (type === 2) {
        // ASCII
        let s = '';
        for (let j = 0; j < Math.min(n, 512) && this.inRange(valueOff + j, 1); j++) {
          const c = this.bytes[valueOff + j];
          if (c === 0) break;
          s += String.fromCharCode(c);
        }
        if (s.trim()) out.set(tag, s.trim());
      } else if (type === 3 || type === 8) {
        const vals: number[] = [];
        for (let j = 0; j < Math.min(n, 16); j++) vals.push(this.u16(valueOff + j * 2));
        out.set(tag, vals.length === 1 ? vals[0] : vals);
      } else if (type === 4 || type === 9) {
        const vals: number[] = [];
        for (let j = 0; j < Math.min(n, 16); j++) {
          vals.push(type === 4 ? this.u32(valueOff + j * 4) : this.i32(valueOff + j * 4));
        }
        out.set(tag, vals.length === 1 ? vals[0] : vals);
      } else if (type === 5 || type === 10) {
        const vals: number[] = [];
        for (let j = 0; j < Math.min(n, 16); j++) {
          const num = type === 5 ? this.u32(valueOff + j * 8) : this.i32(valueOff + j * 8);
          const den = type === 5 ? this.u32(valueOff + j * 8 + 4) : this.i32(valueOff + j * 8 + 4);
          vals.push(den !== 0 ? num / den : 0);
        }
        out.set(tag, vals.length === 1 ? vals[0] : vals);
      } else if (type === 1 || type === 6 || type === 7) {
        const vals: number[] = [];
        for (let j = 0; j < Math.min(n, 16) && this.inRange(valueOff + j, 1); j++) {
          vals.push(this.bytes[valueOff + j]);
        }
        out.set(tag, vals.length === 1 ? vals[0] : vals);
      }
    }
    return out;
  }
}

function asString(v: string | number | number[] | undefined): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
}
function asNumber(v: string | number | number[] | undefined): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (Array.isArray(v) && typeof v[0] === 'number') return v[0];
  return undefined;
}

/** "2024:05:01 13:45:07" -> "2024-05-01 13:45:07" (mantém se não casar). */
function normalizeExifDate(raw?: string): string | undefined {
  if (!raw) return undefined;
  const m = raw.match(/^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}:${m[6]}` : raw;
}

function dmsToDecimal(v: string | number | number[] | undefined, ref?: string): number | undefined {
  if (!Array.isArray(v) || v.length < 3) return undefined;
  const [d, m, s] = v;
  if (![d, m, s].every((x) => Number.isFinite(x))) return undefined;
  let dec = d + m / 60 + s / 3600;
  if (ref && /^[SW]$/i.test(ref.trim())) dec = -dec;
  return Math.abs(dec) <= 180 ? dec : undefined;
}

function parseTiff(bytes: Uint8Array, base: number, result: ExifResult): void {
  const tiff = new TiffReader(bytes, base);
  if (!tiff.ok) return;
  const ifd0 = tiff.readIfd(tiff.firstIfdOffset());
  if (ifd0.size === 0) return;
  result.hasExif = true;

  result.make = asString(ifd0.get(0x010f));
  result.model = asString(ifd0.get(0x0110));
  result.software = asString(ifd0.get(0x0131));
  result.dateTime = normalizeExifDate(asString(ifd0.get(0x0132)));
  result.width = result.width ?? asNumber(ifd0.get(0x0100));
  result.height = result.height ?? asNumber(ifd0.get(0x0101));

  const exifPtr = asNumber(ifd0.get(0x8769));
  if (exifPtr) {
    const exif = tiff.readIfd(base + exifPtr);
    result.dateTimeOriginal =
      normalizeExifDate(asString(exif.get(0x9003))) ??
      normalizeExifDate(asString(exif.get(0x9004)));
    result.width = asNumber(exif.get(0xa002)) ?? result.width;
    result.height = asNumber(exif.get(0xa003)) ?? result.height;
  }

  const gpsPtr = asNumber(ifd0.get(0x8825));
  if (gpsPtr) {
    const gps = tiff.readIfd(base + gpsPtr);
    result.latitude = dmsToDecimal(gps.get(2), asString(gps.get(1)));
    result.longitude = dmsToDecimal(gps.get(4), asString(gps.get(3)));
    const alt = asNumber(gps.get(6));
    if (alt !== undefined) result.altitude = asNumber(gps.get(5)) === 1 ? -alt : alt;
    const gpsDate = asString(gps.get(29));
    const gpsTime = gps.get(7);
    if (gpsDate) {
      const t = Array.isArray(gpsTime)
        ? gpsTime.map((x) => String(Math.floor(x)).padStart(2, '0')).join(':')
        : '';
      result.gpsDateTime = `${gpsDate.replace(/:/g, '-')}${t ? ` ${t} UTC` : ''}`;
    }
  }
}

function parseJpeg(bytes: Uint8Array, result: ExifResult): void {
  let off = 2; // pula SOI
  while (off + 4 <= bytes.length) {
    if (bytes[off] !== 0xff) break;
    const marker = bytes[off + 1];
    if (marker === 0xda || marker === 0xd9) break; // SOS/EOI: fim dos metadados
    const len = (bytes[off + 2] << 8) | bytes[off + 3];
    if (len < 2 || off + 2 + len > bytes.length + 2) break;
    const dataOff = off + 4;
    if (marker === 0xe1 && len >= 8) {
      const header = String.fromCharCode(...bytes.slice(dataOff, dataOff + 6));
      if (header === 'Exif\0\0') parseTiff(bytes, dataOff + 6, result);
    } else if ((marker === 0xc0 || marker === 0xc1 || marker === 0xc2) && len >= 7) {
      result.height = (bytes[dataOff + 1] << 8) | bytes[dataOff + 2];
      result.width = (bytes[dataOff + 3] << 8) | bytes[dataOff + 4];
    }
    off += 2 + len;
  }
}

function parsePng(bytes: Uint8Array, result: ExifResult): void {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let off = 8; // assinatura
  const texts: Record<string, string> = {};
  while (off + 12 <= bytes.length) {
    const len = view.getUint32(off);
    const type = String.fromCharCode(...bytes.slice(off + 4, off + 8));
    const dataOff = off + 8;
    if (len > bytes.length || dataOff + len > bytes.length) break;
    if (type === 'IHDR' && len >= 8) {
      result.width = view.getUint32(dataOff);
      result.height = view.getUint32(dataOff + 4);
    } else if (type === 'tEXt' || type === 'iTXt') {
      const chunk = bytes.slice(dataOff, dataOff + Math.min(len, 4096));
      const nul = chunk.indexOf(0);
      if (nul > 0) {
        const keyword = String.fromCharCode(...chunk.slice(0, nul));
        let rest = chunk.slice(nul + 1);
        if (type === 'iTXt') {
          // keyword\0 compressionFlag compressionMethod language\0 translated\0 text
          if (rest[0] === 1) rest = new Uint8Array(0); // comprimido: não decodifica
          else {
            let skipped = 0;
            let i = 2;
            while (i < rest.length && skipped < 2) if (rest[i++] === 0) skipped++;
            rest = rest.slice(i);
          }
        }
        if (rest.length) {
          texts[keyword] = new TextDecoder('utf-8', { fatal: false })
            .decode(rest)
            .replace(/\0/g, '')
            .slice(0, 500);
        }
      }
    } else if (type === 'eXIf') {
      parseTiff(bytes, dataOff, result);
    } else if (type === 'IEND') {
      break;
    }
    off = dataOff + len + 4; // dados + CRC
  }
  if (Object.keys(texts).length) {
    result.textChunks = texts;
    result.hasExif = true;
    result.software = result.software ?? texts['Software'];
    result.dateTime = result.dateTime ?? texts['Creation Time'] ?? texts['CreateDate'];
  }
}

/** Analisa os bytes de uma imagem e extrai EXIF/GPS/dimensões. Nunca lança. */
export function parseImageExif(input: ArrayBuffer | Uint8Array): ExifResult {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const result: ExifResult = { format: 'desconhecido', hasExif: false };
  try {
    if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8) {
      result.format = 'jpeg';
      parseJpeg(bytes, result);
    } else if (
      bytes.length >= 8 &&
      bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
    ) {
      result.format = 'png';
      parsePng(bytes, result);
    } else if (
      bytes.length >= 4 &&
      ((bytes[0] === 0x49 && bytes[1] === 0x49) || (bytes[0] === 0x4d && bytes[1] === 0x4d))
    ) {
      result.format = 'tiff';
      parseTiff(bytes, 0, result);
    }
  } catch {
    // Arquivo truncado/corrompido: devolve o que já foi extraído.
  }
  if (result.latitude === 0 && result.longitude === 0) {
    result.latitude = undefined;
    result.longitude = undefined;
  }
  return result;
}

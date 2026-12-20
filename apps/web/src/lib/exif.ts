// Reads a camera photo's own time and place from its EXIF block (JPEG APP1), in the browser,
// before the photo is shrunk: re-encoding drops the metadata. Only DateTimeOriginal and the GPS
// position are read; nothing else in the photo is looked at. A photo without EXIF (a screenshot,
// a HEIC the browser can't parse, a picture an app already stripped) reads as all nulls.

export interface PhotoMeta {
  /** When the camera says the photo was taken, as an ISO string (the camera's clock, no zone: read as UTC unless an offset is given). */
  takenAt: string | null;
  lat: number | null;
  lng: number | null;
}

const NONE: PhotoMeta = { takenAt: null, lat: null, lng: null };

const TAG_EXIF_IFD = 0x8769;
const TAG_GPS_IFD = 0x8825;
const TAG_DATETIME_ORIGINAL = 0x9003;
const TAG_OFFSET_TIME_ORIGINAL = 0x9011;
const TAG_GPS_LAT_REF = 0x0001;
const TAG_GPS_LAT = 0x0002;
const TAG_GPS_LNG_REF = 0x0003;
const TAG_GPS_LNG = 0x0004;

/** Reads the EXIF time and place from a JPEG's bytes. Never throws. */
export function readPhotoMeta(buffer: ArrayBuffer): PhotoMeta {
  try {
    return parse(new DataView(buffer));
  } catch {
    return NONE;
  }
}

/** Reads the first 256 KB of a file (EXIF sits at the start) and parses it. */
export async function photoMetaOf(file: Blob): Promise<PhotoMeta> {
  if (file.type && file.type !== "image/jpeg") return NONE;
  return readPhotoMeta(await file.slice(0, 256 * 1024).arrayBuffer());
}

function parse(view: DataView): PhotoMeta {
  if (view.getUint16(0) !== 0xffd8) return NONE;
  let offset = 2;
  while (offset + 4 <= view.byteLength) {
    const marker = view.getUint16(offset);
    if ((marker & 0xff00) !== 0xff00) return NONE;
    const size = view.getUint16(offset + 2);
    // APP1 with "Exif\0\0"
    if (marker === 0xffe1 && view.getUint32(offset + 4) === 0x45786966 && view.getUint16(offset + 8) === 0) {
      return parseTiff(view, offset + 10);
    }
    if (marker === 0xffda) return NONE; // start of scan: no EXIF before the image data
    offset += 2 + size;
  }
  return NONE;
}

function parseTiff(view: DataView, tiff: number): PhotoMeta {
  const order = view.getUint16(tiff);
  const little = order === 0x4949;
  if (!little && order !== 0x4d4d) return NONE;
  const u16 = (at: number) => view.getUint16(at, little);
  const u32 = (at: number) => view.getUint32(at, little);
  if (u16(tiff + 2) !== 42) return NONE;

  /** The entries of one IFD, by tag: [type, count, offset of the value or its pointer field]. */
  const entries = (ifd: number) => {
    const map = new Map<number, { type: number; count: number; at: number }>();
    const n = u16(ifd);
    for (let i = 0; i < n; i++) {
      const e = ifd + 2 + i * 12;
      map.set(u16(e), { type: u16(e + 2), count: u32(e + 4), at: e + 8 });
    }
    return map;
  };
  const sizes: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
  /** Where a value's bytes start: inline when they fit in 4 bytes, else at the pointed-to offset. */
  const valueAt = (entry: { type: number; count: number; at: number }) =>
    (sizes[entry.type] ?? 1) * entry.count <= 4 ? entry.at : tiff + u32(entry.at);
  const ascii = (entry?: { type: number; count: number; at: number }) => {
    if (!entry || entry.type !== 2) return null;
    const start = valueAt(entry);
    let text = "";
    for (let i = 0; i < entry.count; i++) {
      const c = view.getUint8(start + i);
      if (c === 0) break;
      text += String.fromCharCode(c);
    }
    return text;
  };
  const rationals = (entry?: { type: number; count: number; at: number }) => {
    if (!entry || entry.type !== 5) return null;
    const start = valueAt(entry);
    const out: number[] = [];
    for (let i = 0; i < entry.count; i++) {
      const den = u32(start + i * 8 + 4);
      out.push(den === 0 ? NaN : u32(start + i * 8) / den);
    }
    return out;
  };

  const ifd0 = entries(tiff + u32(tiff + 4));
  let takenAt: string | null = null;
  const exifPtr = ifd0.get(TAG_EXIF_IFD);
  if (exifPtr) {
    const exif = entries(tiff + u32(exifPtr.at));
    takenAt = isoFromExif(ascii(exif.get(TAG_DATETIME_ORIGINAL)), ascii(exif.get(TAG_OFFSET_TIME_ORIGINAL)));
  }

  let lat: number | null = null;
  let lng: number | null = null;
  const gpsPtr = ifd0.get(TAG_GPS_IFD);
  if (gpsPtr) {
    const gps = entries(tiff + u32(gpsPtr.at));
    const la = toDegrees(rationals(gps.get(TAG_GPS_LAT)), ascii(gps.get(TAG_GPS_LAT_REF)), "S");
    const lo = toDegrees(rationals(gps.get(TAG_GPS_LNG)), ascii(gps.get(TAG_GPS_LNG_REF)), "W");
    if (la !== null && lo !== null && Math.abs(la) <= 90 && Math.abs(lo) <= 180 && !(la === 0 && lo === 0)) {
      lat = la;
      lng = lo;
    }
  }
  return { takenAt, lat, lng };
}

function toDegrees(parts: number[] | null, ref: string | null, negative: "S" | "W"): number | null {
  if (!parts || parts.length < 3 || parts.some((p) => !Number.isFinite(p))) return null;
  const value = parts[0]! + parts[1]! / 60 + parts[2]! / 3600;
  return Math.round((ref?.trim().toUpperCase() === negative ? -value : value) * 1e7) / 1e7;
}

/** "2026:12:20 09:15:02" (+ optional "+08:00") → ISO. Without an offset the camera's clock is read as UTC. */
export function isoFromExif(value: string | null, offset: string | null = null): string | null {
  const m = value?.match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/);
  if (!m) return null;
  const zone = offset && /^[+-]\d{2}:\d{2}$/.test(offset.trim()) ? offset.trim() : "Z";
  const date = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${zone}`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

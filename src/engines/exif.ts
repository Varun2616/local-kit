/**
 * EXIF / container metadata reader.
 *
 * Parses JPEG APP1 segments (TIFF IFDs, including the Exif and GPS sub-IFDs)
 * plus PNG eXIf/tEXt chunks and WebP EXIF chunks. Read-only: stripping happens
 * by re-encoding through the image engine, which drops every ancillary chunk.
 */

export interface ExifField {
  group: 'Image' | 'Camera' | 'Exposure' | 'GPS' | 'Container';
  tag: string;
  value: string;
}

export interface MetadataReport {
  format: string;
  mimeType: string;
  bytes: number;
  width: number;
  height: number;
  hasExif: boolean;
  fields: ExifField[];
  gps: { latitude: number; longitude: number; altitude?: number } | null;
  warnings: string[];
}

const TAG_NAMES: Record<number, string> = {
  0x0100: 'ImageWidth',
  0x0101: 'ImageHeight',
  0x010e: 'ImageDescription',
  0x010f: 'Make',
  0x0110: 'Model',
  0x0112: 'Orientation',
  0x011a: 'XResolution',
  0x011b: 'YResolution',
  0x0128: 'ResolutionUnit',
  0x0131: 'Software',
  0x0132: 'DateTime',
  0x013b: 'Artist',
  0x8298: 'Copyright',
  0x829a: 'ExposureTime',
  0x829d: 'FNumber',
  0x8822: 'ExposureProgram',
  0x8827: 'ISOSpeedRatings',
  0x9000: 'ExifVersion',
  0x9003: 'DateTimeOriginal',
  0x9004: 'DateTimeDigitized',
  0x9201: 'ShutterSpeedValue',
  0x9202: 'ApertureValue',
  0x9204: 'ExposureBiasValue',
  0x9207: 'MeteringMode',
  0x9209: 'Flash',
  0x920a: 'FocalLength',
  0x9291: 'SubSecTimeOriginal',
  0xa002: 'PixelXDimension',
  0xa003: 'PixelYDimension',
  0xa405: 'FocalLengthIn35mmFilm',
  0xa406: 'SceneCaptureType',
  0xa430: 'CameraOwnerName',
  0xa431: 'BodySerialNumber',
  0xa432: 'LensSpecification',
  0xa433: 'LensMake',
  0xa434: 'LensModel',
};

const GPS_TAGS: Record<number, string> = {
  0x0000: 'GPSVersionID',
  0x0001: 'GPSLatitudeRef',
  0x0002: 'GPSLatitude',
  0x0003: 'GPSLongitudeRef',
  0x0004: 'GPSLongitude',
  0x0005: 'GPSAltitudeRef',
  0x0006: 'GPSAltitude',
  0x0007: 'GPSTimeStamp',
  0x001d: 'GPSDateStamp',
};

const ORIENTATION: Record<number, string> = {
  1: 'Normal',
  2: 'Mirrored horizontally',
  3: 'Rotated 180°',
  4: 'Mirrored vertically',
  5: 'Mirrored and rotated 90° CW',
  6: 'Rotated 90° CW',
  7: 'Mirrored and rotated 90° CCW',
  8: 'Rotated 90° CCW',
};

const EXPOSURE_PROGRAM: Record<number, string> = {
  0: 'Not defined',
  1: 'Manual',
  2: 'Normal program',
  3: 'Aperture priority',
  4: 'Shutter priority',
  5: 'Creative program',
  6: 'Action program',
  7: 'Portrait mode',
  8: 'Landscape mode',
};

const METERING: Record<number, string> = {
  0: 'Unknown',
  1: 'Average',
  2: 'Center-weighted average',
  3: 'Spot',
  4: 'Multi-spot',
  5: 'Pattern',
  6: 'Partial',
  255: 'Other',
};

const FLASH: Record<number, string> = {
  0x0: 'No flash',
  0x1: 'Fired',
  0x5: 'Fired, return light not detected',
  0x7: 'Fired, return light detected',
  0x9: 'Fired, compulsory',
  0x10: 'Off, compulsory',
  0x18: 'Off, auto',
  0x19: 'Fired, auto',
};

interface TiffReader {
  view: DataView;
  little: boolean;
  base: number;
}

function readUint16(view: DataView, offset: number, little: boolean): number {
  return view.getUint16(offset, little);
}

function readUint32(view: DataView, offset: number, little: boolean): number {
  return view.getUint32(offset, little);
}

function readRational(view: DataView, offset: number, little: boolean): number {
  const num = readUint32(view, offset, little);
  const den = readUint32(view, offset + 4, little);
  return den === 0 ? 0 : num / den;
}

function readAscii(view: DataView, offset: number, count: number): string {
  let out = '';
  for (let i = 0; i < count; i++) {
    const code = view.getUint8(offset + i);
    if (code === 0) break;
    out += String.fromCharCode(code);
  }
  return out.trim();
}

const TYPE_SIZES: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };

function readIfd(
  reader: TiffReader,
  ifdOffset: number,
  group: ExifField['group'],
  names: Record<number, string>,
  fields: ExifField[],
  gpsOut: Record<string, number | number[] | string>
): void {
  const { view, little } = reader;
  const base = reader.base + ifdOffset;
  if (base + 2 > view.byteLength) return;
  const count = readUint16(view, base, little);
  for (let i = 0; i < count; i++) {
    const entry = base + 2 + i * 12;
    if (entry + 12 > view.byteLength) break;
    const tag = readUint16(view, entry, little);
    const type = readUint16(view, entry + 2, little);
    const valueCount = readUint32(view, entry + 4, little);
    const size = (TYPE_SIZES[type] ?? 1) * valueCount;
    const valueOffset = size <= 4 ? entry + 8 : reader.base + readUint32(view, entry + 8, little);
    if (valueOffset + size > view.byteLength) continue;

    const name = names[tag] ?? `Tag-0x${tag.toString(16).padStart(4, '0')}`;
    let value = '';

    switch (type) {
      case 2:
        value = readAscii(view, valueOffset, valueCount);
        break;
      case 3:
        value = String(readUint16(view, valueOffset, little));
        break;
      case 4:
        value = String(readUint32(view, valueOffset, little));
        break;
      case 5:
      case 10: {
        const values: number[] = [];
        for (let v = 0; v < valueCount; v++) {
          values.push(readRational(view, valueOffset + v * 8, little));
        }
        value = values.map((v) => (Number.isInteger(v) ? String(v) : v.toFixed(4))).join(', ');
        if (group === 'GPS') gpsOut[name] = values.length === 1 ? values[0] : values;
        break;
      }
      default: {
        const values: number[] = [];
        for (let v = 0; v < Math.min(valueCount, 16); v++) {
          values.push(view.getUint8(valueOffset + v));
        }
        value = values.join(' ');
      }
    }

    if (name === 'Orientation') value = `${value} (${ORIENTATION[Number(value)] ?? 'unknown'})`;
    if (name === 'ExposureProgram') value = `${value} (${EXPOSURE_PROGRAM[Number(value)] ?? 'unknown'})`;
    if (name === 'MeteringMode') value = `${value} (${METERING[Number(value)] ?? 'unknown'})`;
    if (name === 'Flash') value = `${value} (${FLASH[Number(value)] ?? 'unknown'})`;
    if (name === 'ExposureTime') {
      const n = Number(value);
      if (n > 0) value = n < 1 ? `1/${Math.round(1 / n)} s` : `${n} s`;
    }
    if (name === 'FNumber') {
      const n = Number(value);
      if (n > 0) value = `ƒ/${n}`;
    }
    if (name === 'FocalLength') {
      const n = Number(value);
      if (n > 0) value = `${n} mm`;
    }
    if (name === 'ResolutionUnit') value = `${value} (${value === '2' ? 'inches' : value === '3' ? 'cm' : 'none'})`;

    fields.push({
      group: name.startsWith('GPS') ? 'GPS' : group,
      tag: name,
      value: value || '—',
    });

    if (tag === 0x8769 && type === 4) {
      readIfd(reader, readUint32(view, entry + 8, little), 'Camera', TAG_NAMES, fields, gpsOut);
    }
    if (tag === 0x8825 && type === 4) {
      readIfd(reader, readUint32(view, entry + 8, little), 'GPS', GPS_TAGS, fields, gpsOut);
    }
  }
}

function dmsToDecimal(dms: number[], ref: string): number {
  const [d = 0, m = 0, s = 0] = dms;
  const decimal = d + m / 60 + s / 3600;
  return ref === 'S' || ref === 'W' ? -decimal : decimal;
}

async function readJpegExif(bytes: Uint8Array, report: MetadataReport): Promise<void> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.byteLength < 4) return;
  let offset = 2;
  while (offset + 4 < view.byteLength) {
    if (view.getUint8(offset) !== 0xff) break;
    const marker = view.getUint8(offset + 1);
    const length = view.getUint16(offset + 2, false);
    if (marker === 0xe1) {
      const segment = offset + 4;
      if (
        view.getUint32(segment, false) === 0x45786966 &&
        view.getUint16(segment + 4, false) === 0x0000
      ) {
        const tiffStart = segment + 6;
        const endian = view.getUint16(tiffStart, false);
        const little = endian === 0x4949;
        if (!little && endian !== 0x4d4d) break;
        const ifdOffset = readUint32(view, tiffStart + 4, little);
        const reader: TiffReader = { view, little, base: tiffStart };
        const fields: ExifField[] = [];
        const gps: Record<string, number | number[] | string> = {};
        readIfd(reader, ifdOffset, 'Image', TAG_NAMES, fields, gps);
        report.fields.push(...fields);
        report.hasExif = fields.length > 0;

        const lat = gps.GPSLatitude;
        const lon = gps.GPSLongitude;
        if (Array.isArray(lat) && Array.isArray(lon)) {
          report.gps = {
            latitude: dmsToDecimal(lat, String(gps.GPSLatitudeRef ?? 'N')),
            longitude: dmsToDecimal(lon, String(gps.GPSLongitudeRef ?? 'E')),
            altitude: typeof gps.GPSAltitude === 'number' ? gps.GPSAltitude : undefined,
          };
        }
        return;
      }
    }
    if (marker === 0xda) break;
    offset += 2 + length;
  }
}

function readPngChunks(bytes: Uint8Array, report: MetadataReport): void {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder('latin1');
  let offset = 8;
  while (offset + 8 <= view.byteLength) {
    const length = view.getUint32(offset, false);
    const type = decoder.decode(bytes.subarray(offset + 4, offset + 8));
    if (type === 'tEXt' || type === 'iTXt' || type === 'eXIf') {
      const payload = bytes.subarray(offset + 8, Math.min(bytes.length, offset + 8 + length));
      const text = new TextDecoder('utf-8', { fatal: false }).decode(payload);
      const cleaned = text.replace(/[^\x20-\x7e\n\r]+/g, ' ').slice(0, 400).trim();
      report.fields.push({ group: 'Container', tag: type, value: cleaned || `${length} bytes` });
      report.hasExif = true;
    }
    offset += 12 + length;
    if (type === 'IEND') break;
  }
}

export async function readMetadata(file: File): Promise<MetadataReport> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const report: MetadataReport = {
    format: (file.name.split('.').pop() ?? '').toUpperCase(),
    mimeType: file.type || 'application/octet-stream',
    bytes: file.size,
    width: 0,
    height: 0,
    hasExif: false,
    fields: [],
    gps: null,
    warnings: [],
  };

  try {
    const bitmap = await createImageBitmap(file);
    report.width = bitmap.width;
    report.height = bitmap.height;
    bitmap.close();
  } catch {
    report.warnings.push('Dimensions could not be read — the browser could not decode this format.');
  }

  const magic = bytes.subarray(0, 12);
  const isJpeg = magic[0] === 0xff && magic[1] === 0xd8;
  const isPng = magic[0] === 0x89 && magic[1] === 0x50 && magic[2] === 0x4e && magic[3] === 0x47;
  const isWebp = magic[0] === 0x52 && magic[1] === 0x49 && magic[2] === 0x46 && magic[3] === 0x46 && magic[8] === 0x57;

  if (isJpeg) await readJpegExif(bytes, report);
  else if (isPng) readPngChunks(bytes, report);
  else if (isWebp) {
    const index = new TextDecoder('latin1').decode(bytes.subarray(0, 2000)).indexOf('EXIF');
    if (index >= 0) {
      report.hasExif = true;
      report.fields.push({ group: 'Container', tag: 'EXIF', value: 'WebP EXIF chunk present' });
    }
  } else {
    report.warnings.push('No standard metadata container recognised for this format.');
  }

  report.fields.unshift(
    { group: 'Container', tag: 'Format', value: report.format || 'unknown' },
    { group: 'Container', tag: 'MIME type', value: report.mimeType },
    { group: 'Container', tag: 'File size', value: `${(file.size / 1024).toFixed(1)} KB` },
    { group: 'Container', tag: 'Dimensions', value: `${report.width} × ${report.height}` }
  );

  return report;
}

export function formatGps(gps: { latitude: number; longitude: number; altitude?: number }): string {
  const lat = `${Math.abs(gps.latitude).toFixed(6)}° ${gps.latitude >= 0 ? 'N' : 'S'}`;
  const lon = `${Math.abs(gps.longitude).toFixed(6)}° ${gps.longitude >= 0 ? 'E' : 'W'}`;
  return gps.altitude !== undefined ? `${lat}, ${lon} · ${gps.altitude.toFixed(1)} m` : `${lat}, ${lon}`;
}

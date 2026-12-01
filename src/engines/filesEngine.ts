export interface FileHashes {
  md5: string;
  sha1: string;
  sha256: string;
  sha384: string;
  sha512: string;
  crc32: string;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function computeCrc32(bytes: Uint8Array): string {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0');
}

export function computeMd5(bytes: Uint8Array): string {
  const s = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
  ];
  const K = new Uint32Array(64);
  for (let i = 0; i < 64; i++) {
    K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0;
  }

  const origLen = bytes.length;
  const bitLen = BigInt(origLen) * 8n;
  const padLen = ((56 - ((origLen + 1) % 64)) + 64) % 64;
  const totalLen = origLen + 1 + padLen + 8;
  const msg = new Uint8Array(totalLen);
  msg.set(bytes, 0);
  msg[origLen] = 0x80;
  const view = new DataView(msg.buffer);
  view.setBigUint64(totalLen - 8, bitLen, true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

  for (let offset = 0; offset < totalLen; offset += 64) {
    const M = new Uint32Array(16);
    for (let j = 0; j < 16; j++) M[j] = view.getUint32(offset + j * 4, true);

    let A = a0;
    let B = b0;
    let C = c0;
    let D = d0;

    for (let i = 0; i < 64; i++) {
      let F = 0;
      let g = 0;
      if (i < 16) {
        F = (B & C) | (~B & D);
        g = i;
      } else if (i < 32) {
        F = (D & B) | (~D & C);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        F = B ^ C ^ D;
        g = (3 * i + 5) % 16;
      } else {
        F = C ^ (B | ~D);
        g = (7 * i) % 16;
      }
      const temp = D;
      D = C;
      C = B;
      const sum = (A + F + K[i] + M[g]) >>> 0;
      const rot = ((sum << s[i]) | (sum >>> (32 - s[i]))) >>> 0;
      B = (B + rot) >>> 0;
      A = temp;
    }

    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }

  const out = new DataView(new ArrayBuffer(16));
  out.setUint32(0, a0, true);
  out.setUint32(4, b0, true);
  out.setUint32(8, c0, true);
  out.setUint32(12, d0, true);
  return Array.from(new Uint8Array(out.buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function digestHex(algo: 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512', bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const hashBuf = await crypto.subtle.digest(algo, copy.buffer);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function computeAllHashes(bytes: Uint8Array): Promise<FileHashes> {
  const [sha1, sha256, sha384, sha512] = await Promise.all([
    digestHex('SHA-1', bytes),
    digestHex('SHA-256', bytes),
    digestHex('SHA-384', bytes),
    digestHex('SHA-512', bytes),
  ]);
  return {
    md5: computeMd5(bytes),
    sha1,
    sha256,
    sha384,
    sha512,
    crc32: computeCrc32(bytes),
  };
}

export async function computeSha256(bytes: Uint8Array): Promise<string> {
  return digestHex('SHA-256', bytes);
}

const MAGIC_HEADER = new TextEncoder().encode('LKENC1'); // 6 bytes

export async function encryptFileAesGcm(bytes: Uint8Array, password: string): Promise<Uint8Array> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  const aesKey = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 200_000, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, copy.buffer)
  );
  const out = new Uint8Array(MAGIC_HEADER.length + salt.length + iv.length + ciphertext.length);
  out.set(MAGIC_HEADER, 0);
  out.set(salt, MAGIC_HEADER.length);
  out.set(iv, MAGIC_HEADER.length + salt.length);
  out.set(ciphertext, MAGIC_HEADER.length + salt.length + iv.length);
  return out;
}

export async function decryptFileAesGcm(bytes: Uint8Array, password: string): Promise<Uint8Array> {
  if (bytes.length < 35) {
    throw new Error('File is too small to be a valid LKENC1 encrypted archive.');
  }
  const hdr = new TextDecoder().decode(bytes.slice(0, 6));
  if (hdr !== 'LKENC1') {
    throw new Error('Missing LKENC1 magic header — only files encrypted by LocalKit AES-256-GCM are supported.');
  }
  const salt = bytes.slice(6, 22);
  const iv = bytes.slice(22, 34);
  const ciphertext = bytes.slice(34);

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  const aesKey = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 200_000, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, ciphertext);
    return new Uint8Array(plain);
  } catch {
    throw new Error('Decryption failed: incorrect password or corrupted file.');
  }
}

export interface DetectedSignature {
  format: string;
  extension: string;
  mimeType: string;
  category: string;
  confidence: 'Magic bytes' | 'Text heuristic' | 'Unknown';
  signatureHex: string;
}

function startsWithBytes(buf: Uint8Array, offset: number, sig: number[]): boolean {
  if (buf.length < offset + sig.length) return false;
  for (let i = 0; i < sig.length; i++) {
    if (buf[offset + i] !== sig[i]) return false;
  }
  return true;
}

export function detectFileSignature(bytes: Uint8Array, filename = ''): DetectedSignature {
  const sigHex = Array.from(bytes.slice(0, 12))
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join(' ');

  const match = (
    format: string,
    extension: string,
    mimeType: string,
    category: string
  ): DetectedSignature => ({
    format,
    extension,
    mimeType,
    category,
    confidence: 'Magic bytes',
    signatureHex: sigHex,
  });

  if (startsWithBytes(bytes, 0, [0x25, 0x50, 0x44, 0x46, 0x2d])) return match('PDF Document', 'pdf', 'application/pdf', 'Document');
  if (startsWithBytes(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return match('PNG Image', 'png', 'image/png', 'Image');
  if (startsWithBytes(bytes, 0, [0xff, 0xd8, 0xff])) return match('JPEG Image', 'jpg', 'image/jpeg', 'Image');
  if (startsWithBytes(bytes, 0, [0x47, 0x49, 0x46, 0x38])) return match('GIF Image', 'gif', 'image/gif', 'Image');
  if (startsWithBytes(bytes, 0, [0x52, 0x49, 0x46, 0x46]) && startsWithBytes(bytes, 8, [0x57, 0x45, 0x42, 0x50])) return match('WebP Image', 'webp', 'image/webp', 'Image');
  if (startsWithBytes(bytes, 0, [0x52, 0x49, 0x46, 0x46]) && startsWithBytes(bytes, 8, [0x57, 0x41, 0x56, 0x45])) return match('WAV Audio', 'wav', 'audio/wav', 'Audio');
  if (startsWithBytes(bytes, 0, [0x52, 0x49, 0x46, 0x46]) && startsWithBytes(bytes, 8, [0x41, 0x56, 0x49, 0x20])) return match('AVI Video', 'avi', 'video/x-msvideo', 'Video');
  if (startsWithBytes(bytes, 4, [0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66])) return match('AVIF Image', 'avif', 'image/avif', 'Image');
  if (startsWithBytes(bytes, 4, [0x66, 0x74, 0x79, 0x70])) return match('ISO Base Media (MP4 / M4A / MOV)', 'mp4', 'video/mp4', 'Media');
  if (startsWithBytes(bytes, 0, [0x42, 0x4d])) return match('BMP Bitmap', 'bmp', 'image/bmp', 'Image');
  if (startsWithBytes(bytes, 0, [0x00, 0x00, 0x01, 0x00])) return match('Windows Icon (ICO)', 'ico', 'image/x-icon', 'Image');
  if (startsWithBytes(bytes, 0, [0x49, 0x49, 0x2a, 0x00]) || startsWithBytes(bytes, 0, [0x4d, 0x4d, 0x00, 0x2a])) return match('TIFF Image', 'tiff', 'image/tiff', 'Image');
  if (startsWithBytes(bytes, 0, [0x4c, 0x4b, 0x45, 0x4e, 0x43, 0x31])) return match('LocalKit AES-256-GCM Archive', 'lkenc', 'application/octet-stream', 'Encrypted');
  if (startsWithBytes(bytes, 0, [0x50, 0x4b, 0x03, 0x04])) {
    const ext = filename.split('.').pop()?.toLowerCase();
    if (ext === 'docx') return match('Word Document (OOXML ZIP)', 'docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'Document');
    if (ext === 'pptx') return match('PowerPoint Deck (OOXML ZIP)', 'pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'Document');
    if (ext === 'xlsx') return match('Excel Workbook (OOXML ZIP)', 'xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Document');
    if (ext === 'epub') return match('EPUB eBook (ZIP)', 'epub', 'application/epub+zip', 'Document');
    return match('ZIP Archive', 'zip', 'application/zip', 'Archive');
  }
  if (startsWithBytes(bytes, 0, [0x1f, 0x8b, 0x08])) return match('Gzip Archive', 'gz', 'application/gzip', 'Archive');
  if (startsWithBytes(bytes, 0, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) return match('7-Zip Archive', '7z', 'application/x-7z-compressed', 'Archive');
  if (startsWithBytes(bytes, 0, [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07])) return match('RAR Archive', 'rar', 'application/vnd.rar', 'Archive');
  if (startsWithBytes(bytes, 0, [0x42, 0x5a, 0x68])) return match('Bzip2 Archive', 'bz2', 'application/x-bzip2', 'Archive');
  if (startsWithBytes(bytes, 0, [0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00])) return match('XZ Archive', 'xz', 'application/x-xz', 'Archive');
  if (startsWithBytes(bytes, 0, [0x28, 0xb5, 0x2f, 0xfd])) return match('Zstandard Archive', 'zst', 'application/zstd', 'Archive');
  if (startsWithBytes(bytes, 0, [0x49, 0x44, 0x33]) || startsWithBytes(bytes, 0, [0xff, 0xfb])) return match('MP3 Audio', 'mp3', 'audio/mpeg', 'Audio');
  if (startsWithBytes(bytes, 0, [0x66, 0x4c, 0x61, 0x43])) return match('FLAC Audio', 'flac', 'audio/flac', 'Audio');
  if (startsWithBytes(bytes, 0, [0x4f, 0x67, 0x67, 0x53])) return match('Ogg Media', 'ogg', 'audio/ogg', 'Audio');
  if (startsWithBytes(bytes, 0, [0x1a, 0x45, 0xdf, 0xa3])) return match('WebM / Matroska Video', 'webm', 'video/webm', 'Video');
  if (startsWithBytes(bytes, 0, [0x7f, 0x45, 0x4c, 0x46])) return match('ELF Executable / Shared Object', 'elf', 'application/x-elf', 'Binary');
  if (startsWithBytes(bytes, 0, [0x4d, 0x5a])) return match('PE / Windows Executable', 'exe', 'application/vnd.microsoft.portable-executable', 'Binary');
  if (startsWithBytes(bytes, 0, [0x00, 0x61, 0x73, 0x6d])) return match('WebAssembly Binary', 'wasm', 'application/wasm', 'Binary');
  if (startsWithBytes(bytes, 0, [0x53, 0x51, 0x4c, 0x69, 0x74, 0x65])) return match('SQLite 3 Database', 'sqlite', 'application/vnd.sqlite3', 'Database');
  if (startsWithBytes(bytes, 0, [0x77, 0x4f, 0x46, 0x46])) return match('WOFF Web Font', 'woff', 'font/woff', 'Font');
  if (startsWithBytes(bytes, 0, [0x77, 0x4f, 0x46, 0x32])) return match('WOFF2 Web Font', 'woff2', 'font/woff2', 'Font');
  if (startsWithBytes(bytes, 0, [0x00, 0x01, 0x00, 0x00])) return match('TrueType Font', 'ttf', 'font/ttf', 'Font');
  if (startsWithBytes(bytes, 0, [0x4f, 0x54, 0x54, 0x4f])) return match('OpenType Font', 'otf', 'font/otf', 'Font');

  // Text heuristic
  const sample = bytes.slice(0, 1024);
  let printable = 0;
  for (const b of sample) {
    if ((b >= 32 && b <= 126) || b === 9 || b === 10 || b === 13) printable++;
  }
  if (sample.length > 0 && printable / sample.length > 0.9) {
    const str = new TextDecoder('utf-8', { fatal: false }).decode(sample).trimStart();
    if (str.startsWith('<svg') || (str.startsWith('<?xml') && str.includes('<svg'))) {
      return { format: 'SVG Vector Image', extension: 'svg', mimeType: 'image/svg+xml', category: 'Image', confidence: 'Text heuristic', signatureHex: sigHex };
    }
    if (str.startsWith('{') || str.startsWith('[')) {
      return { format: 'JSON Data', extension: 'json', mimeType: 'application/json', category: 'Data', confidence: 'Text heuristic', signatureHex: sigHex };
    }
    if (str.toLowerCase().startsWith('<!doctype html') || str.toLowerCase().startsWith('<html')) {
      return { format: 'HTML Document', extension: 'html', mimeType: 'text/html', category: 'Web', confidence: 'Text heuristic', signatureHex: sigHex };
    }
    if (str.startsWith('<?xml')) {
      return { format: 'XML Document', extension: 'xml', mimeType: 'application/xml', category: 'Data', confidence: 'Text heuristic', signatureHex: sigHex };
    }
    return { format: 'Plain / UTF-8 Text', extension: 'txt', mimeType: 'text/plain', category: 'Text', confidence: 'Text heuristic', signatureHex: sigHex };
  }

  return {
    format: 'Unknown Binary',
    extension: filename.split('.').pop()?.toLowerCase() || 'bin',
    mimeType: 'application/octet-stream',
    category: 'Binary',
    confidence: 'Unknown',
    signatureHex: sigHex,
  };
}

export function computeShannonEntropy(bytes: Uint8Array): number {
  if (bytes.length === 0) return 0;
  const freq = new Uint32Array(256);
  const limit = Math.min(bytes.length, 256 * 1024);
  for (let i = 0; i < limit; i++) freq[bytes[i]]++;
  let entropy = 0;
  for (let i = 0; i < 256; i++) {
    if (freq[i] === 0) continue;
    const p = freq[i] / limit;
    entropy -= p * Math.log2(p);
  }
  return Math.round(entropy * 1000) / 1000;
}

export interface MimeEntry {
  ext: string;
  mime: string;
  description: string;
  category: string;
}

export const MIME_DATABASE: MimeEntry[] = [
  { ext: 'pdf', mime: 'application/pdf', description: 'Portable Document Format', category: 'Document' },
  { ext: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', description: 'Microsoft Word OOXML', category: 'Document' },
  { ext: 'xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', description: 'Microsoft Excel OOXML', category: 'Document' },
  { ext: 'pptx', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', description: 'Microsoft PowerPoint OOXML', category: 'Document' },
  { ext: 'odt', mime: 'application/vnd.oasis.opendocument.text', description: 'OpenDocument Text', category: 'Document' },
  { ext: 'rtf', mime: 'application/rtf', description: 'Rich Text Format', category: 'Document' },
  { ext: 'epub', mime: 'application/epub+zip', description: 'Electronic Publication', category: 'Document' },
  { ext: 'txt', mime: 'text/plain', description: 'Plain Text', category: 'Text' },
  { ext: 'md', mime: 'text/markdown', description: 'Markdown Document', category: 'Text' },
  { ext: 'csv', mime: 'text/csv', description: 'Comma-Separated Values', category: 'Data' },
  { ext: 'tsv', mime: 'text/tab-separated-values', description: 'Tab-Separated Values', category: 'Data' },
  { ext: 'json', mime: 'application/json', description: 'JavaScript Object Notation', category: 'Data' },
  { ext: 'jsonl', mime: 'application/x-ndjson', description: 'Newline-Delimited JSON', category: 'Data' },
  { ext: 'yaml', mime: 'application/yaml', description: 'YAML Configuration', category: 'Data' },
  { ext: 'toml', mime: 'application/toml', description: 'TOML Configuration', category: 'Data' },
  { ext: 'xml', mime: 'application/xml', description: 'Extensible Markup Language', category: 'Data' },
  { ext: 'sql', mime: 'application/sql', description: 'SQL Query Script', category: 'Data' },
  { ext: 'html', mime: 'text/html', description: 'HTML Webpage', category: 'Web' },
  { ext: 'css', mime: 'text/css', description: 'Cascading Style Sheets', category: 'Web' },
  { ext: 'js', mime: 'text/javascript', description: 'JavaScript Module/Script', category: 'Web' },
  { ext: 'mjs', mime: 'text/javascript', description: 'ECMAScript Module', category: 'Web' },
  { ext: 'ts', mime: 'text/typescript', description: 'TypeScript Source', category: 'Code' },
  { ext: 'wasm', mime: 'application/wasm', description: 'WebAssembly Binary', category: 'Binary' },
  { ext: 'png', mime: 'image/png', description: 'Portable Network Graphics', category: 'Image' },
  { ext: 'jpg', mime: 'image/jpeg', description: 'JPEG Raster Image', category: 'Image' },
  { ext: 'jpeg', mime: 'image/jpeg', description: 'JPEG Raster Image', category: 'Image' },
  { ext: 'webp', mime: 'image/webp', description: 'WebP Raster Image', category: 'Image' },
  { ext: 'avif', mime: 'image/avif', description: 'AV1 Image File Format', category: 'Image' },
  { ext: 'gif', mime: 'image/gif', description: 'Graphics Interchange Format', category: 'Image' },
  { ext: 'svg', mime: 'image/svg+xml', description: 'Scalable Vector Graphics', category: 'Image' },
  { ext: 'ico', mime: 'image/x-icon', description: 'Windows Icon Resource', category: 'Image' },
  { ext: 'bmp', mime: 'image/bmp', description: 'Bitmap Raster Image', category: 'Image' },
  { ext: 'tiff', mime: 'image/tiff', description: 'Tagged Image File Format', category: 'Image' },
  { ext: 'heic', mime: 'image/heic', description: 'High Efficiency Image Container', category: 'Image' },
  { ext: 'zip', mime: 'application/zip', description: 'ZIP Archive', category: 'Archive' },
  { ext: 'gz', mime: 'application/gzip', description: 'Gzip Compressed Stream', category: 'Archive' },
  { ext: 'tar', mime: 'application/x-tar', description: 'Tape Archive', category: 'Archive' },
  { ext: '7z', mime: 'application/x-7z-compressed', description: '7-Zip Archive', category: 'Archive' },
  { ext: 'rar', mime: 'application/vnd.rar', description: 'RAR Archive', category: 'Archive' },
  { ext: 'zst', mime: 'application/zstd', description: 'Zstandard Archive', category: 'Archive' },
  { ext: 'xz', mime: 'application/x-xz', description: 'XZ Compressed Archive', category: 'Archive' },
  { ext: 'mp3', mime: 'audio/mpeg', description: 'MPEG Layer-3 Audio', category: 'Audio' },
  { ext: 'wav', mime: 'audio/wav', description: 'Waveform Audio', category: 'Audio' },
  { ext: 'ogg', mime: 'audio/ogg', description: 'Ogg Vorbis Audio', category: 'Audio' },
  { ext: 'flac', mime: 'audio/flac', description: 'Free Lossless Audio Codec', category: 'Audio' },
  { ext: 'aac', mime: 'audio/aac', description: 'Advanced Audio Coding', category: 'Audio' },
  { ext: 'm4a', mime: 'audio/mp4', description: 'MPEG-4 Audio', category: 'Audio' },
  { ext: 'opus', mime: 'audio/opus', description: 'Opus Interactive Audio', category: 'Audio' },
  { ext: 'mp4', mime: 'video/mp4', description: 'MPEG-4 Video', category: 'Video' },
  { ext: 'webm', mime: 'video/webm', description: 'WebM Video Container', category: 'Video' },
  { ext: 'mkv', mime: 'video/x-matroska', description: 'Matroska Video', category: 'Video' },
  { ext: 'mov', mime: 'video/quicktime', description: 'Apple QuickTime Movie', category: 'Video' },
  { ext: 'avi', mime: 'video/x-msvideo', description: 'Audio Video Interleave', category: 'Video' },
  { ext: 'woff', mime: 'font/woff', description: 'Web Open Font Format', category: 'Font' },
  { ext: 'woff2', mime: 'font/woff2', description: 'Web Open Font Format 2', category: 'Font' },
  { ext: 'ttf', mime: 'font/ttf', description: 'TrueType Font', category: 'Font' },
  { ext: 'otf', mime: 'font/otf', description: 'OpenType Font', category: 'Font' },
  { ext: 'sqlite', mime: 'application/vnd.sqlite3', description: 'SQLite Database', category: 'Database' },
  { ext: 'pem', mime: 'application/x-pem-file', description: 'Privacy-Enhanced Mail Certificate', category: 'Security' },
  { ext: 'crt', mime: 'application/x-x509-ca-cert', description: 'X.509 Certificate', category: 'Security' },
  { ext: 'apk', mime: 'application/vnd.android.package-archive', description: 'Android Package', category: 'Binary' },
  { ext: 'exe', mime: 'application/vnd.microsoft.portable-executable', description: 'Windows Executable', category: 'Binary' },
  { ext: 'bin', mime: 'application/octet-stream', description: 'Arbitrary Binary Stream', category: 'Binary' },
];

/**
 * Shared crypto engine.
 *
 * Every /security and /developer tool runs its hashing, encryption, key and
 * token work through this module, so the parameters (PBKDF2 cost, GCM nonce
 * size, key formats) are defined once and behave identically everywhere. All
 * primitives are the browser's own Web Crypto API, plus a local MD5 for
 * checksum compatibility. Nothing here touches the network: plaintext,
 * passphrases and secrets stay in the tab.
 */

function webCrypto(): Crypto {
  const api = globalThis.crypto;
  if (!api || typeof api.getRandomValues !== 'function') {
    throw new Error('Web Crypto is unavailable. Open LocalKit over https:// or localhost.');
  }
  return api;
}

function subtleCrypto(): SubtleCrypto {
  const subtle = webCrypto().subtle;
  if (!subtle) {
    throw new Error('Web Crypto is unavailable. Open LocalKit over https:// or localhost.');
  }
  return subtle;
}

/** Copies into a fresh ArrayBuffer so Web Crypto always receives a plain BufferSource. */
function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function utf8(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  let size = 0;
  for (const part of parts) size += part.byteLength;
  const out = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
}

const HEX_DIGITS = '0123456789abcdef';

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (const byte of bytes) out += HEX_DIGITS[byte >>> 4] + HEX_DIGITS[byte & 0x0f];
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(input: string): Uint8Array {
  const compact = input.replace(/\s+/g, '');
  if (compact === '') return new Uint8Array(0);
  let binary: string;
  try {
    binary = atob(compact);
  } catch {
    throw new Error('Invalid base64 input.');
  }
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

function randomUint32(): number {
  const buffer = new Uint32Array(1);
  webCrypto().getRandomValues(buffer);
  return buffer[0];
}

/** Uniform integer in [0, max) via rejection sampling, so no modulo bias. */
function randomIntBelow(max: number): number {
  if (!Number.isInteger(max) || max <= 0 || max > 0x1_0000_0000) {
    throw new Error('Random range must be a positive integer.');
  }
  const limit = Math.floor(0x1_0000_0000 / max) * max;
  let value = randomUint32();
  while (value >= limit) value = randomUint32();
  return value % max;
}

function shuffleInPlace<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = randomIntBelow(i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export type HashAlgorithm = 'MD5' | 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512';

export type HmacAlgorithm = 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512';

export type HashSet = Record<'md5' | 'sha1' | 'sha256' | 'sha512', string>;

const MD5_SHIFTS = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
];

const MD5_K = (() => {
  const table = new Uint32Array(64);
  for (let i = 0; i < 64; i += 1) {
    table[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x1_0000_0000) >>> 0;
  }
  return table;
})();

/** RFC 1321 in plain TypeScript; kept only for checksum compatibility, never for security. */
function md5Hex(bytes: Uint8Array): string {
  const originalLength = bytes.length;
  const bitLength = BigInt(originalLength) * 8n;
  const padLength = (56 - ((originalLength + 1) % 64) + 64) % 64;
  const totalLength = originalLength + 1 + padLength + 8;
  const message = new Uint8Array(totalLength);
  message.set(bytes, 0);
  message[originalLength] = 0x80;
  const view = new DataView(message.buffer);
  view.setBigUint64(totalLength - 8, bitLength, true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

  for (let offset = 0; offset < totalLength; offset += 64) {
    const words = new Uint32Array(16);
    for (let i = 0; i < 16; i += 1) words[i] = view.getUint32(offset + i * 4, true);

    let a = a0;
    let b = b0;
    let c = c0;
    let d = d0;

    for (let i = 0; i < 64; i += 1) {
      let f: number;
      let g: number;
      if (i < 16) {
        f = (b & c) | (~b & d);
        g = i;
      } else if (i < 32) {
        f = (d & b) | (~d & c);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        f = b ^ c ^ d;
        g = (3 * i + 5) % 16;
      } else {
        f = c ^ (b | ~d);
        g = (7 * i) % 16;
      }
      const sum = (a + f + MD5_K[i] + words[g]) >>> 0;
      const shift = MD5_SHIFTS[i];
      const rotated = ((sum << shift) | (sum >>> (32 - shift))) >>> 0;
      const previousD = d;
      d = c;
      c = b;
      b = (b + rotated) >>> 0;
      a = previousD;
    }

    a0 = (a0 + a) >>> 0;
    b0 = (b0 + b) >>> 0;
    c0 = (c0 + c) >>> 0;
    d0 = (d0 + d) >>> 0;
  }

  const digest = new Uint8Array(16);
  const digestView = new DataView(digest.buffer);
  digestView.setUint32(0, a0, true);
  digestView.setUint32(4, b0, true);
  digestView.setUint32(8, c0, true);
  digestView.setUint32(12, d0, true);
  return bytesToHex(digest);
}

async function digestHex(algorithm: Exclude<HashAlgorithm, 'MD5'>, bytes: Uint8Array): Promise<string> {
  const digest = await subtleCrypto().digest(algorithm, toArrayBuffer(bytes));
  return bytesToHex(new Uint8Array(digest));
}

/**
 * Hashes UTF-8 text and returns lowercase hex.
 *
 * MD5 is broken for signatures and password storage; it is offered only for
 * checksum compatibility and for matching legacy hashes. SHA-1 is likewise
 * deprecated for anything an attacker can influence.
 */
export async function hashText(algorithm: HashAlgorithm, text: string): Promise<string> {
  if (algorithm === 'MD5') return md5Hex(utf8(text));
  return digestHex(algorithm, utf8(text));
}

/** Encodes the text once and returns its MD5, SHA-1, SHA-256 and SHA-512 digests in hex. */
export async function hashTextAll(text: string): Promise<HashSet> {
  const bytes = utf8(text);
  const [sha1, sha256, sha512] = await Promise.all([
    digestHex('SHA-1', bytes),
    digestHex('SHA-256', bytes),
    digestHex('SHA-512', bytes),
  ]);
  return { md5: md5Hex(bytes), sha1, sha256, sha512 };
}

async function hmacBytes(
  algorithm: HmacAlgorithm,
  key: Uint8Array,
  message: Uint8Array
): Promise<Uint8Array> {
  if (key.length === 0) throw new Error('HMAC key cannot be empty.');
  const subtle = subtleCrypto();
  const cryptoKey = await subtle.importKey(
    'raw',
    toArrayBuffer(key),
    { name: 'HMAC', hash: algorithm },
    false,
    ['sign']
  );
  const signature = await subtle.sign('HMAC', cryptoKey, toArrayBuffer(message));
  return new Uint8Array(signature);
}

/**
 * Computes HMAC over the UTF-8 message and returns lowercase hex.
 *
 * A short or human-chosen secret gives an attacker an offline oracle, so use
 * at least 32 random bytes for anything that guards real data.
 */
export async function hmac(algorithm: HmacAlgorithm, key: string, message: string): Promise<string> {
  return bytesToHex(await hmacBytes(algorithm, utf8(key), utf8(message)));
}

const ENVELOPE_PREFIX = 'LK1';
const PBKDF2_ITERATIONS = 210_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const GCM_TAG_BYTES = 16;

function decodeBase64OrThrow(part: string): Uint8Array {
  try {
    return base64ToBytes(part);
  } catch {
    throw new Error('Not a LocalKit encrypted payload.');
  }
}

async function deriveAesKey(passphrase: string, salt: Uint8Array, usage: KeyUsage): Promise<CryptoKey> {
  const subtle = subtleCrypto();
  const keyMaterial = await subtle.importKey(
    'raw',
    toArrayBuffer(utf8(passphrase)),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    [usage]
  );
}

/**
 * Encrypts text with AES-256-GCM and a PBKDF2-SHA256 key, returning a
 * self-describing envelope: `LK1.<salt>.<iv>.<ciphertext+tag>`, base64 fields.
 *
 * PBKDF2 runs 210,000 iterations. The iteration count is not stored in the
 * envelope, so LK1 payloads are tied to this exact cost; changing it later
 * would need a new version prefix to stay decryptable. An empty passphrase is
 * accepted but offers no protection.
 */
export async function encryptText(plaintext: string, passphrase: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const iv = randomBytes(IV_BYTES);
  const key = await deriveAesKey(passphrase, salt, 'encrypt');
  const ciphertext = new Uint8Array(
    await subtleCrypto().encrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv) },
      key,
      toArrayBuffer(utf8(plaintext))
    )
  );
  return [ENVELOPE_PREFIX, bytesToBase64(salt), bytesToBase64(iv), bytesToBase64(ciphertext)].join('.');
}

/**
 * Decrypts an `LK1` envelope produced by {@link encryptText}.
 *
 * GCM authentication means a wrong passphrase and a tampered payload fail the
 * same way, so the error cannot tell an attacker whether the passphrase was
 * close. A correct passphrase is the only thing that produces plaintext.
 */
export async function decryptText(envelope: string, passphrase: string): Promise<string> {
  const parts = envelope.trim().split('.');
  if (parts.length !== 4 || parts[0] !== ENVELOPE_PREFIX) {
    throw new Error('Not a LocalKit encrypted payload.');
  }
  const salt = decodeBase64OrThrow(parts[1]);
  const iv = decodeBase64OrThrow(parts[2]);
  const ciphertext = decodeBase64OrThrow(parts[3]);
  if (salt.length !== SALT_BYTES || iv.length !== IV_BYTES || ciphertext.length < GCM_TAG_BYTES) {
    throw new Error('Not a LocalKit encrypted payload.');
  }
  const key = await deriveAesKey(passphrase, salt, 'decrypt');
  try {
    const plaintext = await subtleCrypto().decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv) },
      key,
      toArrayBuffer(ciphertext)
    );
    return new TextDecoder('utf-8', { fatal: true }).decode(plaintext);
  } catch {
    throw new Error('Wrong passphrase or corrupted payload.');
  }
}

/**
 * Returns cryptographically random bytes from the platform CSPRNG.
 *
 * Use this for salts, IVs and secrets. `Math.random()` is not a substitute.
 */
export function randomBytes(length: number): Uint8Array {
  if (!Number.isInteger(length) || length < 0) {
    throw new Error('Byte length must be a non-negative integer.');
  }
  const out = new Uint8Array(length);
  for (let offset = 0; offset < length; offset += 0x10000) {
    webCrypto().getRandomValues(out.subarray(offset, Math.min(offset + 0x10000, length)));
  }
  return out;
}

/** Returns lowercase hex with exactly `length` characters (odd lengths use half a byte of entropy). */
export function randomHex(length: number): string {
  if (!Number.isInteger(length) || length < 0) {
    throw new Error('Hex length must be a non-negative integer.');
  }
  return bytesToHex(randomBytes(Math.ceil(length / 2))).slice(0, length);
}

/** Returns the standard base64 encoding (with padding) of `bytes` random bytes. */
export function randomBase64(bytes: number): string {
  return bytesToBase64(randomBytes(bytes));
}

export type RandomAlphabet = 'alnum' | 'alpha' | 'numeric' | 'hex' | 'urlsafe' | 'ascii';

const RANDOM_ALPHABETS: Record<RandomAlphabet, string> = {
  alnum: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789',
  alpha: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz',
  numeric: '0123456789',
  hex: '0123456789abcdef',
  urlsafe: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-',
  ascii: Array.from({ length: 94 }, (_, index) => String.fromCharCode(33 + index)).join(''),
};

/**
 * Builds a random string from the chosen alphabet using rejection sampling,
 * so every character is equally likely. `ascii` means printable ASCII 33..126.
 */
export function randomString(length: number, alphabet: RandomAlphabet): string {
  if (!Number.isInteger(length) || length < 0) {
    throw new Error('String length must be a non-negative integer.');
  }
  const pool = RANDOM_ALPHABETS[alphabet];
  if (!pool) {
    throw new Error('Unknown alphabet. Choose alnum, alpha, numeric, hex, urlsafe or ascii.');
  }
  let out = '';
  for (let i = 0; i < length; i += 1) out += pool[randomIntBelow(pool.length)];
  return out;
}

/**
 * Generates a URL-safe NanoID. The default 21 characters carry about 126 bits
 * of entropy; shorten it only for non-secret identifiers.
 */
export function nanoid(length = 21): string {
  return randomString(length, 'urlsafe');
}

function formatUuid(bytes: Uint8Array): string {
  const hex = bytesToHex(bytes);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Generates an RFC 4122 version 4 (random) UUID. */
export function uuidV4(): string {
  const bytes = randomBytes(16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return formatUuid(bytes);
}

/**
 * Generates an RFC 9562 version 7 UUID whose first 48 bits are the current
 * Unix time in milliseconds, followed by version/variant bits and randomness.
 *
 * The timestamp is visible to anyone holding the ID, so do not use time-ordered
 * IDs where creation time is sensitive. 74 random bits remain for uniqueness.
 */
export function uuidV7(): string {
  const bytes = randomBytes(16);
  const timestamp = Date.now().toString(16).padStart(12, '0');
  for (let i = 0; i < 6; i += 1) {
    bytes[i] = Number.parseInt(timestamp.slice(i * 2, i * 2 + 2), 16);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return formatUuid(bytes);
}

/**
 * Generates a numeric PIN. Without a leading zero the space shrinks from
 * 10^digits to 9 * 10^(digits-1), about 0.05 bits less.
 *
 * PINs are low entropy; they are only as strong as the rate limit in front of them.
 */
export function pinCode(digits: number, allowLeadingZero: boolean): string {
  if (!Number.isInteger(digits) || digits < 1 || digits > 32) {
    throw new Error('PIN length must be between 1 and 32 digits.');
  }
  let out = allowLeadingZero ? String(randomIntBelow(10)) : String(1 + randomIntBelow(9));
  while (out.length < digits) out += String(randomIntBelow(10));
  return out;
}

/**
 * 653 short, common English words used by the passphrase generator.
 *
 * 653 words is 9.35 bits per word, and every word is lowercase ASCII with no
 * hyphens or accents, so the generated phrase is easy to type and read back.
 */
export const PASSPHRASE_WORDS: readonly string[] = [
  'age', 'air', 'anchor', 'answer', 'ant', 'anvil', 'apple', 'apricot', 'arrow', 'ash',
  'autumn', 'avocado', 'axe', 'baby', 'bacon', 'badge', 'badger', 'bag', 'bagel', 'ball',
  'balloon', 'banana', 'band', 'bark', 'barley', 'barrel', 'basil', 'basket', 'bat', 'battery',
  'beach', 'bead', 'bean', 'bear', 'beaver', 'bee', 'beef', 'beetle', 'bell', 'belt',
  'bench', 'berry', 'bike', 'bird', 'birthday', 'bison', 'blade', 'blanket', 'bloom', 'blossom',
  'boar', 'boat', 'body', 'bolt', 'bone', 'book', 'boot', 'bottle', 'bowl', 'box',
  'brain', 'branch', 'bread', 'breath', 'breeze', 'brick', 'bridge', 'brook', 'broom', 'broth',
  'brush', 'bubble', 'bucket', 'bulb', 'bun', 'bush', 'butter', 'button', 'cabbage', 'cabin',
  'cable', 'cage', 'cake', 'camel', 'camera', 'camp', 'candle', 'candy', 'cane', 'canvas',
  'canyon', 'cap', 'card', 'care', 'carpet', 'carrot', 'cart', 'case', 'cashew', 'castle',
  'cat', 'cause', 'cave', 'celery', 'center', 'cereal', 'chain', 'chair', 'chalk', 'chance',
  'cheese', 'cheetah', 'cherry', 'chicken', 'child', 'chili', 'cider', 'circle', 'city', 'clam',
  'class', 'clock', 'cloth', 'cloud', 'coast', 'coat', 'cobra', 'cocoa', 'coffee', 'coin',
  'color', 'comb', 'compass', 'condor', 'cookie', 'cord', 'cork', 'corn', 'corner', 'couch',
  'country', 'course', 'cousin', 'cow', 'coyote', 'crab', 'crane', 'crate', 'cream', 'creek',
  'crow', 'crowd', 'cucumber', 'cup', 'curry', 'curtain', 'cushion', 'dance', 'date', 'dawn',
  'day', 'deer', 'desert', 'desk', 'dew', 'dirt', 'dish', 'dog', 'dolphin', 'donkey',
  'donut', 'door', 'dove', 'drawer', 'dream', 'dress', 'drum', 'duck', 'dune', 'dust',
  'eagle', 'earth', 'east', 'eclipse', 'edge', 'eel', 'egg', 'elk', 'emu', 'envelope',
  'event', 'face', 'falcon', 'family', 'fan', 'farm', 'father', 'feeling', 'fence', 'fennel',
  'fern', 'ferret', 'field', 'fig', 'finch', 'fire', 'fish', 'flag', 'flame', 'flask',
  'flint', 'flood', 'flour', 'flute', 'fog', 'forest', 'fork', 'fox', 'frame', 'friend',
  'frog', 'frost', 'future', 'galaxy', 'game', 'garden', 'garlic', 'gear', 'gecko', 'gift',
  'ginger', 'girl', 'glacier', 'glass', 'glove', 'glue', 'goat', 'gold', 'goose', 'gorilla',
  'grape', 'grass', 'gravel', 'gravy', 'group', 'grove', 'guitar', 'hail', 'ham', 'hammer',
  'hand', 'handle', 'harbor', 'hat', 'hawk', 'head', 'heart', 'hen', 'heron', 'hill',
  'hinge', 'history', 'home', 'honey', 'hook', 'hope', 'horn', 'horse', 'hose', 'hound',
  'hour', 'house', 'ibis', 'ice', 'idea', 'iron', 'island', 'jaguar', 'jam', 'jar',
  'jelly', 'jewel', 'job', 'journey', 'jug', 'juice', 'jungle', 'kale', 'kettle', 'key',
  'king', 'kite', 'kiwi', 'knife', 'knot', 'koala', 'ladder', 'lady', 'lake', 'lamb',
  'lamp', 'land', 'language', 'lantern', 'latch', 'laugh', 'lava', 'law', 'leaf', 'lemon',
  'lemur', 'lens', 'lentil', 'leopard', 'letter', 'lettuce', 'lever', 'lid', 'life', 'light',
  'lime', 'line', 'lion', 'lizard', 'llama', 'lobster', 'lock', 'log', 'love', 'lynx',
  'magnet', 'man', 'mango', 'map', 'maple', 'market', 'mask', 'mat', 'meadow', 'medal',
  'melon', 'memory', 'meteor', 'milk', 'mind', 'mint', 'minute', 'mirror', 'mist', 'mole',
  'money', 'monkey', 'month', 'moon', 'moose', 'mop', 'morning', 'moss', 'moth', 'mother',
  'mountain', 'mouse', 'mud', 'muffin', 'mule', 'mushroom', 'music', 'nail', 'name', 'needle',
  'net', 'newt', 'night', 'noodle', 'north', 'note', 'number', 'oasis', 'oat', 'ocean',
  'office', 'olive', 'onion', 'orange', 'order', 'otter', 'oven', 'owl', 'paddle', 'page',
  'pan', 'pancake', 'panda', 'panther', 'papaya', 'paper', 'parcel', 'parrot', 'party', 'pasta',
  'pea', 'peace', 'peach', 'peanut', 'pear', 'pebble', 'pen', 'pencil', 'people', 'pepper',
  'piano', 'picture', 'pie', 'pig', 'pigeon', 'pin', 'pine', 'pineapple', 'pipe', 'place',
  'plan', 'planet', 'plate', 'plow', 'plug', 'plum', 'pocket', 'point', 'pole', 'pond',
  'pony', 'pool', 'pot', 'potato', 'pouch', 'power', 'prairie', 'pretzel', 'price', 'problem',
  'puma', 'pump', 'pumpkin', 'purse', 'quail', 'queen', 'question', 'quilt', 'rabbit', 'raccoon',
  'racket', 'radio', 'radish', 'rail', 'rain', 'rainbow', 'raisin', 'rake', 'ram', 'rat',
  'raven', 'reason', 'reef', 'ribbon', 'rice', 'ridge', 'ring', 'river', 'road', 'robe',
  'robin', 'rock', 'rocket', 'rod', 'room', 'root', 'rope', 'rug', 'ruler', 'sack',
  'saddle', 'sail', 'salad', 'salmon', 'salsa', 'salt', 'sand', 'sauce', 'saw', 'scarf',
  'school', 'science', 'scissors', 'screw', 'sea', 'seal', 'season', 'seed', 'shadow', 'shape',
  'shark', 'sheep', 'shelf', 'shell', 'shield', 'shirt', 'shoe', 'shovel', 'shrew', 'shrimp',
  'sign', 'silk', 'sink', 'sister', 'skate', 'ski', 'skirt', 'skunk', 'sky', 'sled',
  'sleep', 'sleeve', 'sloth', 'smile', 'snail', 'snake', 'snow', 'soap', 'sock', 'sofa',
  'soil', 'song', 'sound', 'soup', 'south', 'space', 'spade', 'sparrow', 'spice', 'spider',
  'spinach', 'sponge', 'spool', 'spoon', 'spring', 'squash', 'squid', 'squirrel', 'stag', 'stamp',
  'star', 'steam', 'stew', 'stick', 'stone', 'stool', 'storm', 'story', 'stream', 'street',
  'string', 'sugar', 'suit', 'summer', 'sun', 'sunset', 'swamp', 'swan', 'sword', 'syrup',
  'table', 'taco', 'tank', 'tape', 'tea', 'team', 'tent', 'thing', 'thread', 'thunder',
  'ticket', 'tide', 'tiger', 'tile', 'time', 'tin', 'toad', 'toast', 'tomato', 'tool',
  'torch', 'towel', 'town', 'toy', 'train', 'tray', 'tree', 'trophy', 'trout', 'truth',
  'tube', 'tuna', 'tunnel', 'turnip', 'turtle', 'umbrella', 'valley', 'vanilla', 'vase', 'veil',
  'vest', 'village', 'vine', 'vinegar', 'viper', 'voice', 'volcano', 'waffle', 'wagon', 'walk',
  'wall', 'walnut', 'walrus', 'war', 'wasp', 'water', 'wave', 'way', 'week', 'west',
  'whale', 'wheat', 'wheel', 'whistle', 'wind', 'window', 'wing', 'winter', 'wire', 'wolf',
  'woman', 'wombat', 'wood', 'word', 'work', 'world', 'worm', 'yak', 'yarn', 'year',
  'yogurt', 'zebra', 'zipper',
];

const DICTIONARY_SET: ReadonlySet<string> = new Set(PASSPHRASE_WORDS);

const COMMON_PASSWORDS: ReadonlySet<string> = new Set([
  '123456', '123456789', 'qwerty', 'password', '111111', '12345678', 'abc123', '1234567',
  'password1', '12345', '1234567890', 'iloveyou', '000000', '123123', '654321', 'qwerty123',
  '1q2w3e4r', 'admin', 'letmein', 'monkey', 'dragon', 'welcome', 'football', 'baseball',
  'sunshine', 'princess', 'master', 'shadow', 'superman', 'batman', 'trustno1', 'passw0rd',
  'hello', 'freedom', 'whatever', 'qazwsx', 'charlie', 'donald', 'password123', 'password12',
  'qwertyuiop', 'asdfghjkl', 'zxcvbnm', 'starwars', 'flower', 'loveme', 'password!', 'qwerty1',
]);

export interface PasswordOptions {
  length: number;
  count: number;
  lowercase: boolean;
  uppercase: boolean;
  numbers: boolean;
  symbols: boolean;
  excludeAmbiguous: boolean;
}

const LOWERCASE_CHARS = 'abcdefghijklmnopqrstuvwxyz';
const UPPERCASE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const NUMBER_CHARS = '0123456789';
const SYMBOL_CHARS = '!@#$%^&*()-_=+[]{};:,.?/<>~';
const AMBIGUOUS_CHARS: ReadonlySet<string> = new Set(['I', 'l', '1', 'O', '0', 'o', '|', '`', "'", '"', ';', ':', '.', ',', '~']);

function usableChars(pool: string, excludeAmbiguous: boolean): string {
  if (!excludeAmbiguous) return pool;
  return [...pool].filter((char) => !AMBIGUOUS_CHARS.has(char)).join('');
}

/**
 * Generates readable random passwords, including at least one character from
 * every selected class (when `length` is at least the number of classes, which
 * it should be for the guarantee to mean anything) and then shuffling.
 *
 * Excluding ambiguous characters (`I l 1 O 0 o` and easy-to-mistype
 * punctuation) shrinks the alphabet, so the same length is slightly weaker.
 */
export function generatePasswords(options: PasswordOptions): string[] {
  if (!Number.isInteger(options.length) || options.length < 1) {
    throw new Error('Password length must be a positive integer.');
  }
  if (!Number.isInteger(options.count) || options.count < 1) {
    throw new Error('Password count must be a positive integer.');
  }
  const pools: string[] = [];
  if (options.lowercase) pools.push(usableChars(LOWERCASE_CHARS, options.excludeAmbiguous));
  if (options.uppercase) pools.push(usableChars(UPPERCASE_CHARS, options.excludeAmbiguous));
  if (options.numbers) pools.push(usableChars(NUMBER_CHARS, options.excludeAmbiguous));
  if (options.symbols) pools.push(usableChars(SYMBOL_CHARS, options.excludeAmbiguous));
  const activePools = pools.filter((pool) => pool.length > 0);
  if (activePools.length === 0) {
    throw new Error('Select at least one character class.');
  }
  const alphabet = activePools.join('');
  const passwords: string[] = [];
  for (let index = 0; index < options.count; index += 1) {
    const chars: string[] = [];
    for (const pool of activePools) {
      if (chars.length >= options.length) break;
      chars.push(pool[randomIntBelow(pool.length)]);
    }
    while (chars.length < options.length) {
      chars.push(alphabet[randomIntBelow(alphabet.length)]);
    }
    passwords.push(shuffleInPlace(chars).join(''));
  }
  return passwords;
}

/**
 * Entropy in bits for `wordsCount` independently chosen words from a list of
 * `listSize`. This assumes uniform selection; a hand-picked or repeated word
 * list carries less. Add about 3.32 bits for an appended digit.
 */
export function passphraseEntropy(wordsCount: number, listSize: number): number {
  if (wordsCount <= 0 || listSize <= 1) return 0;
  return Math.round(wordsCount * Math.log2(listSize) * 100) / 100;
}

/**
 * Builds a diceware-style passphrase from the built-in 653-word list, or from
 * a caller-supplied list.
 *
 * `capitalise` title-cases every word and `includeNumber` appends one random
 * digit, which adds about 3.32 bits. The entropy of a custom list is only as
 * good as that list's randomness, so `passphraseEntropy` should be given the
 * real size.
 */
export function generatePassphrase(
  words: number,
  separator: string,
  capitalise: boolean,
  includeNumber: boolean,
  wordlist: readonly string[] = PASSPHRASE_WORDS
): string {
  if (!Number.isInteger(words) || words < 1) {
    throw new Error('Passphrase word count must be a positive integer.');
  }
  const source = wordlist.map((word) => word.trim()).filter((word) => word.length > 0);
  if (source.length < 2) {
    throw new Error('A passphrase word list needs at least two non-empty words.');
  }
  const chosen: string[] = [];
  for (let index = 0; index < words; index += 1) {
    const word = source[randomIntBelow(source.length)];
    chosen.push(capitalise ? word.charAt(0).toUpperCase() + word.slice(1) : word);
  }
  if (includeNumber) chosen.push(String(randomIntBelow(10)));
  return chosen.join(separator);
}

export type PasswordScore = 0 | 1 | 2 | 3 | 4;

export interface PasswordStrength {
  score: PasswordScore;
  label: string;
  guessesLog10: number;
  crackTimes: { online: string; fastHash: string; offline: string };
}

const STRENGTH_LABELS: readonly string[] = ['Very weak', 'Weak', 'Fair', 'Strong', 'Very strong'];

function charsetSize(password: string): number {
  let size = 0;
  if (/[a-z]/.test(password)) size += 26;
  if (/[A-Z]/.test(password)) size += 26;
  if (/[0-9]/.test(password)) size += 10;
  if (/\s/.test(password)) size += 1;
  if (/[^a-zA-Z0-9\s]/.test(password)) size += 32;
  if (/[^\x20-\x7e]/.test(password)) size += 128;
  return Math.max(size, 1);
}

function charClassSize(char: string): number {
  if (/[a-z]/.test(char)) return 26;
  if (/[A-Z]/.test(char)) return 26;
  if (/[0-9]/.test(char)) return 10;
  return 32;
}

function repeatPenaltyBits(password: string): number {
  const chars = [...password];
  let penalty = 0;
  let run = 1;
  for (let i = 1; i <= chars.length; i += 1) {
    if (i < chars.length && chars[i] === chars[i - 1]) {
      run += 1;
      continue;
    }
    if (run > 1) penalty += (run - 1) * Math.log2(charClassSize(chars[i - 1])) - Math.log2(run);
    run = 1;
  }
  return penalty;
}

const KEYBOARD_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm', '1234567890'];

function sequencePenaltyBits(password: string): number {
  const chars = [...password.toLowerCase()];
  const codes = chars.map((char) => char.charCodeAt(0));
  let penalty = 0;
  let start = 0;
  while (start + 1 < codes.length) {
    const direction = codes[start + 1] - codes[start];
    if (Math.abs(direction) !== 1) {
      start += 1;
      continue;
    }
    let end = start + 1;
    while (end + 1 < codes.length && codes[end + 1] - codes[end] === direction) end += 1;
    const runLength = end - start + 1;
    if (runLength >= 3) penalty += (runLength - 2) * Math.log2(charClassSize(chars[start]));
    start = end;
  }
  return penalty;
}

function keyboardPenaltyBits(password: string): number {
  const lower = password.toLowerCase();
  let penalty = 0;
  for (const row of KEYBOARD_ROWS) {
    for (const variant of [row, [...row].reverse().join('')]) {
      for (let length = variant.length; length >= 4; length -= 1) {
        let found = false;
        for (let start = 0; start + length <= variant.length; start += 1) {
          if (lower.includes(variant.slice(start, start + length))) {
            found = true;
            break;
          }
        }
        if (found) {
          penalty += (length - 3) * Math.log2(26);
          break;
        }
      }
    }
  }
  return penalty;
}

function dictionaryPenaltyBits(password: string): number {
  const lower = password.toLowerCase();
  let penalty = 0;
  let hits = 0;
  for (const word of DICTIONARY_SET) {
    if (word.length < 4 || !lower.includes(word)) continue;
    penalty += Math.log2(DICTIONARY_SET.size) * 0.75;
    hits += 1;
    if (hits === 2) break;
  }
  for (const common of COMMON_PASSWORDS) {
    if (common.length >= 4 && lower.includes(common)) {
      penalty += 14;
      break;
    }
  }
  return penalty;
}

function formatCrackTime(seconds: number): string {
  if (!Number.isFinite(seconds)) return 'longer than the age of the universe';
  if (seconds < 1) return 'less than a second';
  const units: { seconds: number; name: string }[] = [
    { seconds: 31_557_600, name: 'year' },
    { seconds: 2_629_800, name: 'month' },
    { seconds: 604_800, name: 'week' },
    { seconds: 86_400, name: 'day' },
    { seconds: 3_600, name: 'hour' },
    { seconds: 60, name: 'minute' },
    { seconds: 1, name: 'second' },
  ];
  for (const unit of units) {
    if (seconds < unit.seconds) continue;
    const value = seconds / unit.seconds;
    if (unit.name === 'year') {
      if (value >= 1e9) return 'over a billion years';
      if (value >= 1e6) return 'over a million years';
      if (value >= 1e3) return `${Math.round(value / 1e3)} thousand years`;
    }
    const rounded = value >= 10 ? Math.round(value) : Math.round(value * 10) / 10;
    return `${rounded} ${unit.name}${rounded === 1 ? '' : 's'}`;
  }
  return 'less than a second';
}

/**
 * Estimates password strength as guesses = alphabet size ^ length, then
 * subtracts documented penalties for repeated runs, character sequences,
 * keyboard walks and dictionary words.
 *
 * This is an honest heuristic, not a proof: it assumes an attacker who knows
 * the alphabet and the built-in word list but not the password. Human-chosen
 * passwords are correlated in ways this cannot see, so treat the result as an
 * upper bound. Crack times use 10 guesses/s online, 10^10/s for a fast hash on
 * a GPU, and 10^4/s for a slow KDF, and they assume half the search space is
 * exhausted on average.
 */
export function passwordStrength(password: string): PasswordStrength {
  const length = [...password].length;
  if (length === 0) {
    return {
      score: 0,
      label: STRENGTH_LABELS[0],
      guessesLog10: 0,
      crackTimes: {
        online: 'less than a second',
        fastHash: 'less than a second',
        offline: 'less than a second',
      },
    };
  }

  const rawBits = length * Math.log2(charsetSize(password));
  const penalties =
    repeatPenaltyBits(password) +
    sequencePenaltyBits(password) +
    keyboardPenaltyBits(password) +
    dictionaryPenaltyBits(password);
  const bits = Math.max(rawBits - penalties, 0.5);
  let guessesLog10 = bits / Math.log2(10);

  const lower = password.toLowerCase();
  const exactCommon = COMMON_PASSWORDS.has(lower);
  const containsCommon = exactCommon || [...COMMON_PASSWORDS].some((word) => word.length >= 4 && lower.includes(word));
  if (exactCommon) {
    guessesLog10 = Math.min(guessesLog10, 3);
  } else if (DICTIONARY_SET.has(lower)) {
    guessesLog10 = Math.min(guessesLog10, Math.log10(DICTIONARY_SET.size) + 0.5);
  } else if (containsCommon) {
    guessesLog10 = Math.min(guessesLog10, 8);
  }
  guessesLog10 = Math.round(Math.max(guessesLog10, 0) * 100) / 100;
  const guesses = Math.pow(10, guessesLog10) / 2;

  let score: PasswordScore = 0;
  if (guessesLog10 >= 12) score = 4;
  else if (guessesLog10 >= 9) score = 3;
  else if (guessesLog10 >= 6) score = 2;
  else if (guessesLog10 >= 3) score = 1;
  if (length < 12 && score > 3) score = 3;
  if (length < 8 && score > 1) score = 1;

  return {
    score,
    label: STRENGTH_LABELS[score],
    guessesLog10,
    crackTimes: {
      online: formatCrackTime(guesses / 10),
      fastHash: formatCrackTime(guesses / 10_000_000_000),
      offline: formatCrackTime(guesses / 10_000),
    },
  };
}

export interface JwtDecodeResult {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  signature: string;
  valid: boolean;
  error?: string;
}

export interface JwtTiming {
  expiry?: Date;
  issuedAt?: Date;
  notBefore?: Date;
  expired: boolean;
  secondsLeft?: number;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Malformed token.';
}

function decodeJwtSegment(segment: string, label: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    const bytes = fromBase64Url(segment);
    parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new Error(`JWT ${label} is not valid base64url-encoded JSON.`);
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error(`JWT ${label} must be a JSON object.`);
  }
  return parsed as Record<string, unknown>;
}

function secondsClaim(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/**
 * Reports the time claims of a JWT payload. `expired` is true when `exp` is at
 * or before now; `secondsLeft` is negative after expiry, which is easier to
 * render than an absent value.
 */
export function jwtTiming(payload: Record<string, unknown>): JwtTiming {
  const nowSeconds = Date.now() / 1000;
  const exp = secondsClaim(payload.exp);
  const iat = secondsClaim(payload.iat);
  const nbf = secondsClaim(payload.nbf);
  return {
    expiry: exp === undefined ? undefined : new Date(exp * 1000),
    issuedAt: iat === undefined ? undefined : new Date(iat * 1000),
    notBefore: nbf === undefined ? undefined : new Date(nbf * 1000),
    expired: exp !== undefined && nowSeconds >= exp,
    secondsLeft: exp === undefined ? undefined : Math.floor(exp - nowSeconds),
  };
}

/**
 * Decodes a compact JWT for inspection.
 *
 * `valid` here means the three segments decode, the token carries a signature,
 * it is not `alg: "none"`, and it is inside its `exp`/`nbf` window. The
 * signature is NOT checked, because decoding has no key; call
 * {@link verifyJwtHs256} before trusting a token.
 */
export function decodeJwt(token: string): JwtDecodeResult {
  const parts = token.trim().split('.');
  if (parts.length !== 3) {
    return {
      header: {},
      payload: {},
      signature: '',
      valid: false,
      error: 'A JWT must have three dot-separated segments.',
    };
  }

  let header: Record<string, unknown>;
  try {
    header = decodeJwtSegment(parts[0], 'header');
  } catch (error) {
    return { header: {}, payload: {}, signature: parts[2], valid: false, error: errorMessage(error) };
  }

  let payload: Record<string, unknown>;
  try {
    payload = decodeJwtSegment(parts[1], 'payload');
  } catch (error) {
    return { header, payload: {}, signature: parts[2], valid: false, error: errorMessage(error) };
  }

  if (parts[2] === '') {
    return { header, payload, signature: '', valid: false, error: 'This token has no signature segment.' };
  }
  if (header.alg === 'none') {
    return { header, payload, signature: parts[2], valid: false, error: 'Unsigned token: header alg is "none".' };
  }
  const timing = jwtTiming(payload);
  if (timing.expired) {
    return { header, payload, signature: parts[2], valid: false, error: 'Token has expired (exp is in the past).' };
  }
  if (timing.notBefore && timing.notBefore.getTime() > Date.now()) {
    return {
      header,
      payload,
      signature: parts[2],
      valid: false,
      error: 'Token is not valid yet (nbf is in the future).',
    };
  }
  return { header, payload, signature: parts[2], valid: true };
}

/**
 * Signs a payload with HS256 (HMAC-SHA256) and a shared secret, producing a
 * compact JWT with header `{"alg":"HS256","typ":"JWT"}`.
 *
 * The payload is used verbatim, so add `iat`/`exp` yourself if you want an
 * expiry. HS256 is symmetric: every verifier can also mint tokens, so use an
 * asymmetric algorithm when the verifier is not trusted with signing.
 */
export async function signJwtHs256(payload: Record<string, unknown>, secret: string): Promise<string> {
  if (secret === '') throw new Error('JWT secret cannot be empty.');
  const header = { alg: 'HS256', typ: 'JWT' };
  const encodedHeader = toBase64Url(utf8(JSON.stringify(header)));
  const encodedPayload = toBase64Url(utf8(JSON.stringify(payload)));
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signature = await hmacBytes('SHA-256', utf8(secret), utf8(signingInput));
  return `${signingInput}.${toBase64Url(signature)}`;
}

/**
 * Verifies an HS256 signature and rejects anything whose header is not HS256,
 * which blocks `alg: none` and algorithm-confusion tricks.
 *
 * This checks authenticity only; expiry is a separate decision, so call
 * {@link jwtTiming} on the decoded payload as well.
 */
export async function verifyJwtHs256(token: string, secret: string): Promise<boolean> {
  if (secret === '') return false;
  const parts = token.trim().split('.');
  if (parts.length !== 3 || parts[2] === '') return false;
  let header: Record<string, unknown>;
  try {
    header = decodeJwtSegment(parts[0], 'header');
  } catch {
    return false;
  }
  if (header.alg !== 'HS256') return false;
  const expected = await hmacBytes('SHA-256', utf8(secret), utf8(`${parts[0]}.${parts[1]}`));
  let provided: Uint8Array;
  try {
    provided = fromBase64Url(parts[2]);
  } catch {
    return false;
  }
  return constantTimeBytesEqual(expected, provided);
}

export interface RsaKeyPair {
  publicKeyPem: string;
  privateKeyPem: string;
  jwk: JsonWebKey;
}

export interface EcKeyPair {
  publicKeyPem: string;
  privateKeyPem: string;
}

/**
 * Generates an RSASSA-PKCS1-v1_5 key pair with SHA-256, exported as SPKI and
 * PKCS#8 PEM plus the public key's JWK.
 *
 * Keys are extractable because the point of the tool is to hand them to you;
 * that also means the private key lives in page memory as plain text. Generate
 * production keys on a machine you control, and never paste a real private key
 * into a shared browser profile.
 */
export async function generateRsaKeyPair(bits: 2048 | 3072 | 4096): Promise<RsaKeyPair> {
  if (bits !== 2048 && bits !== 3072 && bits !== 4096) {
    throw new Error('RSA key size must be 2048, 3072 or 4096 bits.');
  }
  const pair = await subtleCrypto().generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: bits,
      publicExponent: new Uint8Array([0x01, 0x00, 0x01]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify']
  );
  const spki = await subtleCrypto().exportKey('spki', pair.publicKey);
  const pkcs8 = await subtleCrypto().exportKey('pkcs8', pair.privateKey);
  const jwk = await subtleCrypto().exportKey('jwk', pair.publicKey);
  return {
    publicKeyPem: bytesToPem(new Uint8Array(spki), 'PUBLIC KEY'),
    privateKeyPem: bytesToPem(new Uint8Array(pkcs8), 'PRIVATE KEY'),
    jwk,
  };
}

/**
 * Generates an ECDSA key pair on P-256, P-384 or P-521, exported as SPKI and
 * PKCS#8 PEM. As with RSA, extraction is deliberate and the private key exists
 * in page memory.
 */
export async function generateEcKeyPair(curve: 'P-256' | 'P-384' | 'P-521'): Promise<EcKeyPair> {
  if (curve !== 'P-256' && curve !== 'P-384' && curve !== 'P-521') {
    throw new Error('EC curve must be P-256, P-384 or P-521.');
  }
  const pair = await subtleCrypto().generateKey(
    { name: 'ECDSA', namedCurve: curve },
    true,
    ['sign', 'verify']
  );
  const spki = await subtleCrypto().exportKey('spki', pair.publicKey);
  const pkcs8 = await subtleCrypto().exportKey('pkcs8', pair.privateKey);
  return {
    publicKeyPem: bytesToPem(new Uint8Array(spki), 'PUBLIC KEY'),
    privateKeyPem: bytesToPem(new Uint8Array(pkcs8), 'PRIVATE KEY'),
  };
}

interface DerElement {
  tag: number;
  value: Uint8Array;
  next: number;
}

function readDerElement(bytes: Uint8Array, offset: number): DerElement {
  if (offset < 0 || offset + 2 > bytes.length) {
    throw new Error('Malformed DER: truncated element header.');
  }
  const tag = bytes[offset];
  let cursor = offset + 1;
  let length = bytes[cursor];
  cursor += 1;
  if ((length & 0x80) !== 0) {
    const count = length & 0x7f;
    if (count === 0 || count > 3) {
      throw new Error('Malformed DER: unsupported length encoding.');
    }
    length = 0;
    for (let i = 0; i < count; i += 1) {
      if (cursor >= bytes.length) throw new Error('Malformed DER: truncated length.');
      length = (length << 8) | bytes[cursor];
      cursor += 1;
    }
  }
  if (cursor + length > bytes.length) {
    throw new Error('Malformed DER: element runs past the end of the buffer.');
  }
  return { tag, value: bytes.subarray(cursor, cursor + length), next: cursor + length };
}

function derChildren(element: DerElement): DerElement[] {
  const children: DerElement[] = [];
  let offset = 0;
  while (offset < element.value.length) {
    const child = readDerElement(element.value, offset);
    children.push(child);
    offset = child.next;
  }
  return children;
}

function decodeOid(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  const parts: number[] = [];
  let value = 0;
  for (let i = 0; i < bytes.length; i += 1) {
    value = value * 128 + (bytes[i] & 0x7f);
    if ((bytes[i] & 0x80) !== 0) continue;
    if (parts.length === 0) {
      const first = Math.min(2, Math.floor(value / 40));
      parts.push(first, value - first * 40);
    } else {
      parts.push(value);
    }
    value = 0;
  }
  return parts.join('.');
}

const OID_RSA_ENCRYPTION = '1.2.840.113549.1.1.1';
const OID_EC_PUBLIC_KEY = '1.2.840.10045.2.1';
const EC_SSH_CURVES: Record<string, string> = {
  '1.2.840.10045.3.1.7': 'nistp256',
  '1.3.132.0.34': 'nistp384',
  '1.3.132.0.35': 'nistp521',
};

interface RsaPublicNumbers {
  modulus: Uint8Array;
  exponent: Uint8Array;
}

function parseRsaPublicKey(der: Uint8Array): RsaPublicNumbers {
  const outer = readDerElement(der, 0);
  if (outer.tag !== 0x30) throw new Error('Not a DER-encoded RSA public key.');
  const children = derChildren(outer);

  if (children.length === 2 && children[0].tag === 0x02 && children[1].tag === 0x02) {
    return { modulus: children[0].value, exponent: children[1].value };
  }

  if (children.length === 2 && children[0].tag === 0x30 && children[1].tag === 0x03) {
    const algorithm = derChildren(children[0]);
    const oid = algorithm[0];
    if (!oid || oid.tag !== 0x06 || decodeOid(oid.value) !== OID_RSA_ENCRYPTION) {
      throw new Error('That public key is not an RSA key.');
    }
    const bitString = children[1].value;
    if (bitString.length < 3 || bitString[0] !== 0) throw new Error('Malformed RSA public key.');
    const inner = readDerElement(bitString.subarray(1), 0);
    const numbers = derChildren(inner);
    const modulus = numbers[0];
    const exponent = numbers[1];
    if (!modulus || !exponent || modulus.tag !== 0x02 || exponent.tag !== 0x02) {
      throw new Error('Malformed RSA public key.');
    }
    return { modulus: modulus.value, exponent: exponent.value };
  }

  throw new Error('Unsupported RSA public key encoding.');
}

function publicKeyKind(der: Uint8Array): 'rsa' | 'ec' | 'unknown' {
  const outer = readDerElement(der, 0);
  if (outer.tag !== 0x30) return 'unknown';
  const children = derChildren(outer);
  if (children.length === 2 && children[0].tag === 0x02) return 'rsa';
  if (children.length === 2 && children[0].tag === 0x30 && children[1].tag === 0x03) {
    const algorithm = derChildren(children[0]);
    const oid = algorithm[0];
    if (oid && oid.tag === 0x06) {
      const dotted = decodeOid(oid.value);
      if (dotted === OID_RSA_ENCRYPTION) return 'rsa';
      if (dotted === OID_EC_PUBLIC_KEY) return 'ec';
    }
  }
  return 'unknown';
}

function parseEcPublicKey(der: Uint8Array): { sshType: string; curve: string; point: Uint8Array } {
  const outer = readDerElement(der, 0);
  if (outer.tag !== 0x30) throw new Error('Not a DER-encoded EC public key.');
  const children = derChildren(outer);
  const algorithm = children[0] ? derChildren(children[0]) : [];
  const curveOid = algorithm[1];
  if (!curveOid || curveOid.tag !== 0x06) throw new Error('Unsupported EC public key.');
  const curve = EC_SSH_CURVES[decodeOid(curveOid.value)];
  if (!curve) throw new Error('Unsupported EC curve. Expected P-256, P-384 or P-521.');
  const bitString = children[1];
  if (!bitString || bitString.tag !== 0x03 || bitString.value.length < 3 || bitString.value[0] !== 0) {
    throw new Error('Malformed EC public key.');
  }
  return { sshType: `ecdsa-sha2-${curve}`, curve, point: bitString.value.subarray(1) };
}

function encodeUint32(value: number): Uint8Array {
  const out = new Uint8Array(4);
  new DataView(out.buffer).setUint32(0, value, false);
  return out;
}

function sshField(bytes: Uint8Array): Uint8Array {
  return concatBytes(encodeUint32(bytes.length), bytes);
}

/** OpenSSH mpint: strip leading zeros, then add one back if the high bit is set. */
function sshMpint(raw: Uint8Array): Uint8Array {
  let start = 0;
  while (start < raw.length - 1 && raw[start] === 0) start += 1;
  const trimmed = raw.subarray(start);
  const needsPadding = trimmed.length > 0 && (trimmed[0] & 0x80) !== 0;
  const out = new Uint8Array(trimmed.length + (needsPadding ? 1 : 0));
  out.set(trimmed, needsPadding ? 1 : 0);
  return out;
}

function sshPublicBlob(der: Uint8Array): Uint8Array {
  const kind = publicKeyKind(der);
  if (kind === 'rsa') {
    const { modulus, exponent } = parseRsaPublicKey(der);
    return concatBytes(
      sshField(utf8('ssh-rsa')),
      sshField(sshMpint(exponent)),
      sshField(sshMpint(modulus))
    );
  }
  if (kind === 'ec') {
    const { sshType, curve, point } = parseEcPublicKey(der);
    return concatBytes(sshField(utf8(sshType)), sshField(utf8(curve)), sshField(point));
  }
  throw new Error('Only RSA and EC public keys are supported in OpenSSH format.');
}

/**
 * Converts an RSA public key PEM (SPKI or PKCS#1) into an OpenSSH
 * `ssh-rsa AAAA...` line that `ssh-keygen -l -f` accepts.
 *
 * The blob is `key type`, exponent and modulus as length-prefixed mpints, per
 * RFC 4253. The optional comment is appended after a space.
 */
export async function rsaPublicKeyToSsh(publicKeyPem: string, comment?: string): Promise<string> {
  const { modulus, exponent } = parseRsaPublicKey(pemToBytes(publicKeyPem));
  const blob = concatBytes(
    sshField(utf8('ssh-rsa')),
    sshField(sshMpint(exponent)),
    sshField(sshMpint(modulus))
  );
  const suffix = comment && comment.trim() ? ` ${comment.trim()}` : '';
  return `ssh-rsa ${bytesToBase64(blob)}${suffix}`;
}

/**
 * OpenSSH-style `SHA256:...` fingerprint of a public key, hashing the SSH wire
 * blob (not the PEM) so the value matches `ssh-keygen -lf`.
 *
 * RSA and EC P-256/P-384/P-521 keys are supported; Ed25519 and DSA PEMs throw
 * rather than silently returning a fingerprint in a different format.
 */
export async function fingerprintSha256(publicKeyPem: string): Promise<string> {
  const blob = sshPublicBlob(pemToBytes(publicKeyPem));
  const digest = new Uint8Array(await subtleCrypto().digest('SHA-256', toArrayBuffer(blob)));
  return `SHA256:${bytesToBase64(digest).replace(/=+$/, '')}`;
}

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/**
 * Decodes RFC 4648 base32. Spaces, dashes, lowercase and missing padding are
 * accepted because authenticator secrets are usually shown grouped and lowercased.
 * Any character outside A-Z/2-7 throws instead of being skipped silently.
 */
export function base32Decode(input: string): Uint8Array {
  const cleaned = input.replace(/[\s-]/g, '').replace(/=+$/, '').toUpperCase();
  const out: number[] = [];
  let bits = 0;
  let value = 0;
  for (const char of cleaned) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index < 0) {
      throw new Error('Invalid base32 secret. Use the letters A-Z and digits 2-7.');
    }
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

/** Encodes RFC 4648 base32 (uppercase). Padding is off unless `pad` is true. */
export function base32Encode(bytes: Uint8Array, pad = false): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  if (pad) {
    while (out.length % 8 !== 0) out += '=';
  }
  return out;
}

export interface TotpOptions {
  digits?: 6 | 8;
  period?: number;
  timestamp?: number;
}

export interface TotpResult {
  code: string;
  secondsRemaining: number;
  period: number;
}

async function hotpCode(key: Uint8Array, counter: number, digits: number): Promise<string> {
  const message = new Uint8Array(8);
  const view = new DataView(message.buffer);
  view.setUint32(0, Math.floor(counter / 0x1_0000_0000), false);
  view.setUint32(4, counter % 0x1_0000_0000, false);
  const digest = await hmacBytes('SHA-1', key, message);
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    (digest[offset + 1] << 16) |
    (digest[offset + 2] << 8) |
    digest[offset + 3];
  return String(binary % 10 ** digits).padStart(digits, '0');
}

/**
 * Generates a TOTP code (RFC 6238: HMAC-SHA1, 30-second period, 6 digits by
 * default) and reports how long it stays valid.
 *
 * The base32 secret is the long-term shared seed: anyone who reads it can mint
 * codes forever, so never log it, put it in a URL or paste a production secret
 * into a browser you do not control. TOTP is also phishable; it is a second
 * factor, not a replacement for a password.
 */
export async function generateTotp(secret: string, options: TotpOptions = {}): Promise<TotpResult> {
  const key = base32Decode(secret);
  if (key.length === 0) {
    throw new Error('TOTP secret is empty. Paste the base32 secret from your authenticator setup.');
  }
  const digits = options.digits ?? 6;
  if (digits !== 6 && digits !== 8) throw new Error('TOTP digits must be 6 or 8.');
  const period = options.period ?? 30;
  if (!Number.isInteger(period) || period <= 0) {
    throw new Error('TOTP period must be a positive whole number of seconds.');
  }
  const timestamp = options.timestamp ?? Date.now();
  if (!Number.isFinite(timestamp) || timestamp < 0) {
    throw new Error('TOTP timestamp must be a non-negative millisecond value.');
  }
  const counter = Math.floor(timestamp / 1000 / period);
  const code = await hotpCode(key, counter, digits);
  const elapsed = Math.floor(timestamp / 1000) % period;
  return {
    code,
    secondsRemaining: elapsed === 0 ? period : period - elapsed,
    period,
  };
}

function constantTimeBytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  let difference = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i += 1) {
    difference |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return difference === 0;
}

/**
 * Compares two strings without an early exit, reducing (but not eliminating)
 * timing leaks. Length is still observable, and JS engines do not guarantee
 * constant-time execution, so use it for token comparison, not for secrets
 * that must survive a local timing attacker.
 */
export function constantTimeEqual(a: string, b: string): boolean {
  let difference = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i += 1) {
    difference |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return difference === 0;
}

/** Encodes bytes as unpadded base64url (RFC 4648 section 5). */
export function toBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Decodes base64url, tolerating missing or extra padding, and throws on anything else. */
export function fromBase64Url(input: string): Uint8Array {
  const compact = input.trim().replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(compact)) {
    throw new Error('Invalid base64url string.');
  }
  const body = compact.replace(/=+$/, '');
  const padded = body + '='.repeat((4 - (body.length % 4)) % 4);
  try {
    return base64ToBytes(padded);
  } catch {
    throw new Error('Invalid base64url string.');
  }
}

/**
 * Wraps DER bytes in a PEM block with base64 wrapped at 64 columns. The result
 * ends with a newline, matching what OpenSSL and ssh-keygen emit.
 */
export function bytesToPem(bytes: Uint8Array, label: string): string {
  const body = bytesToBase64(bytes);
  const lines = body.match(/.{1,64}/g) ?? [];
  return `-----BEGIN ${label}-----\n${lines.join('\n')}\n-----END ${label}-----\n`;
}

/**
 * Extracts the DER bytes from a PEM block. Labels are accepted as-is, but
 * legacy encrypted PEM bodies (with `Proc-Type:` headers) throw because their
 * body is not plain base64.
 */
export function pemToBytes(pem: string): Uint8Array {
  const match = /-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/i.exec(pem);
  if (!match) {
    throw new Error('That does not look like a PEM block. Expected BEGIN and END marker lines.');
  }
  const body = match[2];
  if (/^[A-Za-z-]+:[ \t]/m.test(body)) {
    throw new Error('Encrypted or header-bearing PEM is not supported. Use an unencrypted key.');
  }
  return base64ToBytes(body.replace(/\s+/g, ''));
}

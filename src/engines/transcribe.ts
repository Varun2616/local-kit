/**
 * Offline speech-to-text: FFmpeg extracts mono 16 kHz audio from any media file, then a Whisper
 * model running in a Web Worker turns it into timed segments. The model is served by this app.
 */
import { execVideoCommand, releaseFFmpeg } from './video';

export const SPEECH_SAMPLE_RATE = 16000;
export const SPEECH_WINDOW_SECONDS = 30;
/** Folder under public/models, filled by scripts/fetch-model.mjs. */
export const SPEECH_MODEL_ID = 'whisper-base-27a07b4b';

/** FFmpeg WebAssembly holds the whole file inside a 2 GB address space. */
const MAX_INPUT_BYTES = 1.5 * 1024 ** 3;

export const SPEECH_LANGUAGES =
  'en zh de es ru ko fr ja pt tr pl ca nl ar sv it id hi fi vi he uk el ms cs ro da hu ta no th ur hr bg lt la mi ml cy sk te fa lv bn sr az sl kn et mk br eu is hy ne mn bs kk sq sw gl mr pa si km sn yo so af oc ka be tg sd gu am yi lo uz fo ht ps tk nn mt sa lb my bo tl mg as tt haw ln ha ba jw su'.split(
    ' '
  );

export interface TranscriptSegment {
  start: number;
  end: number;
  text: string;
}

export interface RawSpeechChunk {
  timestamp: [number | null, number | null];
  text: string;
}

export interface TranscribeRequest {
  pcm: Int16Array;
  /** Whisper language code, or null to detect it from the first speech. */
  language: string | null;
  translate: boolean;
  /** Path of the models folder on this origin. It must not be a full URL: the library rejects those. */
  modelRoot: string;
  wasmPaths: { mjs: string; wasm: string };
}

export type TranscribeEvent =
  | { type: 'loading'; ratio: number }
  | { type: 'language'; language: string }
  | { type: 'progress'; ratio: number; segments: TranscriptSegment[] }
  | { type: 'done' }
  | { type: 'error'; message: string };

/* ------------------------------------------------------------------ */
/* Windowing                                                           */
/* ------------------------------------------------------------------ */

/** Index of the first audible sample at or after `from`, or the end when only silence is left. */
export function findSpeech(pcm: Int16Array, from: number): number {
  const frame = SPEECH_SAMPLE_RATE / 10;
  const threshold = 100; // about -50 dBFS; Whisper invents text when it is fed silence
  for (let start = from; start < pcm.length; start += frame) {
    const end = Math.min(start + frame, pcm.length);
    let sum = 0;
    for (let i = start; i < end; i++) sum += pcm[i] * pcm[i];
    if (Math.sqrt(sum / (end - start)) >= threshold) return Math.max(from, start - frame * 2);
  }
  return pcm.length;
}

/**
 * Turns one window's chunks into segments and says how far to move on. A sentence cut off by the
 * window edge has no end time, so it is dropped and heard again from its start in the next window.
 */
export function readWindow(
  chunks: RawSpeechChunk[],
  windowSeconds: number,
  isLast: boolean
): { segments: TranscriptSegment[]; advance: number } {
  const segments: TranscriptSegment[] = [];
  let advance = windowSeconds;
  for (const chunk of chunks) {
    const start = Math.min(chunk.timestamp[0] ?? 0, windowSeconds);
    const cutOff = chunk.timestamp[1] === null;
    if (cutOff && !isLast && start >= 1) {
      advance = start;
      break;
    }
    const end = cutOff ? windowSeconds : Math.min(chunk.timestamp[1] as number, windowSeconds);
    const text = chunk.text.trim();
    if (text) segments.push({ start, end: Math.max(end, start), text });
    advance = end >= 1 ? end : windowSeconds;
  }
  return { segments, advance };
}

/** Whisper can get stuck repeating a line over music or noise; keep at most two in a row. */
export function appendSegments(all: TranscriptSegment[], next: TranscriptSegment[]): void {
  for (const segment of next) {
    if (all.at(-1)?.text === segment.text && all.at(-2)?.text === segment.text) continue;
    all.push(segment);
  }
}

/* ------------------------------------------------------------------ */
/* Export formats                                                      */
/* ------------------------------------------------------------------ */

export function formatTimestamp(seconds: number, decimalMark: ',' | '.' = '.'): string {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const pad = (value: number, width = 2) => String(value).padStart(width, '0');
  return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(
    Math.floor(ms / 1000) % 60
  )}${decimalMark}${pad(ms % 1000, 3)}`;
}

const LINE_CHARS = 42;

function wrapLines(text: string): string[] {
  const lines: string[] = [];
  for (const word of text.split(/\s+/)) {
    // Languages written without spaces arrive as one long word, so cut those by length.
    const letters = Array.from(word);
    for (let i = 0; i < letters.length; i += LINE_CHARS) {
      const piece = letters.slice(i, i + LINE_CHARS).join('');
      const last = lines.at(-1);
      if (i === 0 && last !== undefined && last.length + 1 + piece.length <= LINE_CHARS) {
        lines[lines.length - 1] = `${last} ${piece}`;
      } else {
        lines.push(piece);
      }
    }
  }
  return lines;
}

/** Splits long segments into two-line cues, sharing the time out by text length. */
export function toSubtitleCues(segments: TranscriptSegment[]): TranscriptSegment[] {
  return segments.flatMap((segment) => {
    const lines = wrapLines(segment.text);
    const total = lines.reduce((sum, line) => sum + line.length, 0);
    const cues: TranscriptSegment[] = [];
    let start = segment.start;
    for (let i = 0; i < lines.length; i += 2) {
      const pair = lines.slice(i, i + 2);
      const share = pair.reduce((sum, line) => sum + line.length, 0) / total;
      const end = i + 2 >= lines.length ? segment.end : start + (segment.end - segment.start) * share;
      cues.push({ start, end, text: pair.join('\n') });
      start = end;
    }
    return cues;
  });
}

export type TranscriptFormat = 'txt' | 'timed' | 'srt' | 'vtt';

export function formatTranscript(segments: TranscriptSegment[], format: TranscriptFormat): string {
  switch (format) {
    case 'txt':
      return segments.map((s) => s.text).join('\n');
    case 'timed':
      return segments.map((s) => `[${formatTimestamp(s.start).slice(0, 8)}] ${s.text}`).join('\n');
    case 'srt':
      return toSubtitleCues(segments)
        .map((c, i) => `${i + 1}\n${formatTimestamp(c.start, ',')} --> ${formatTimestamp(c.end, ',')}\n${c.text}\n`)
        .join('\n');
    case 'vtt': {
      const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      return `WEBVTT\n\n${toSubtitleCues(segments)
        .map((c) => `${formatTimestamp(c.start)} --> ${formatTimestamp(c.end)}\n${escape(c.text)}\n`)
        .join('\n')}`;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Running                                                             */
/* ------------------------------------------------------------------ */

export async function extractSpeechAudio(
  file: File,
  onProgress?: (ratio: number, message?: string) => void
): Promise<Int16Array> {
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('This file is over 1.5 GB, which is too large to open in the browser. Split it first.');
  }
  try {
    const { data } = await execVideoCommand(
      file,
      'pcm',
      (i, o) => ['-i', i, '-vn', '-ac', '1', '-ar', String(SPEECH_SAMPLE_RATE), '-c:a', 'pcm_s16le', '-f', 's16le', o],
      onProgress
    );
    if (data.byteLength < 2) throw new Error('This file has no audio to transcribe.');
    return new Int16Array(data.slice(0, data.byteLength & ~1).buffer);
  } catch (e) {
    if (e instanceof Error && /does not contain any stream|matches no streams/i.test(e.message)) {
      throw new Error('This file has no audio track, so there is nothing to transcribe.');
    }
    throw e;
  } finally {
    // FFmpeg's memory never shrinks; hand it back before the speech model loads.
    releaseFFmpeg();
  }
}

/** Starts a transcription in its own worker and returns a function that stops it. */
export async function startTranscription(
  options: Pick<TranscribeRequest, 'pcm' | 'language' | 'translate'>,
  onEvent: (event: TranscribeEvent) => void
): Promise<() => void> {
  const [mjs, wasm] = await Promise.all([
    import('onnxruntime-web/ort-wasm-simd-threaded.mjs?url'),
    import('onnxruntime-web/ort-wasm-simd-threaded.wasm?url'),
  ]);
  const absolute = (url: string) => new URL(url, window.location.href).href;
  const worker = new Worker(new URL('./transcribe.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }: MessageEvent<TranscribeEvent>) => {
    if (data.type === 'done' || data.type === 'error') worker.terminate();
    onEvent(data);
  };
  worker.onerror = (e) => {
    worker.terminate();
    onEvent({ type: 'error', message: e.message || 'The speech engine could not start.' });
  };
  const request: TranscribeRequest = {
    ...options,
    modelRoot: new URL('models/', window.location.href).pathname,
    wasmPaths: { mjs: absolute(mjs.default), wasm: absolute(wasm.default) },
  };
  worker.postMessage(request, [options.pcm.buffer]);
  return () => worker.terminate();
}

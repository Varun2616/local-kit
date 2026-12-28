/**
 * Client-side video transcoding, editing, GIF creation, frame extraction, and stream inspection
 * powered by lazy-loaded @ffmpeg/ffmpeg + local @ffmpeg/core WASM assets (100% offline-capable).
 */
import type { FFmpeg } from '@ffmpeg/ffmpeg';

export type VideoContainer = 'mp4' | 'webm' | 'mov' | 'mkv' | 'avi';
export type AudioExtractFormat = 'mp3' | 'wav' | 'm4a' | 'ogg';
export type RotatePreset = '90cw' | '90ccw' | '180' | 'hflip' | 'vflip';

export interface VideoStreamSummary {
  duration: string;
  bitrate: string;
  videoCodec: string;
  resolution: string;
  fps: string;
  audioCodec: string;
  rawLog: string;
}

let ffmpegSingleton: FFmpeg | null = null;
let ffmpegLoadingPromise: Promise<FFmpeg> | null = null;

/**
 * Lazily loads @ffmpeg/ffmpeg with bundled local core JS + WASM URLs (zero CDN/network fetches).
 */
export async function getFFmpeg(onProgress?: (ratio: number, message?: string) => void): Promise<FFmpeg> {
  if (ffmpegSingleton?.loaded) return ffmpegSingleton;
  if (ffmpegLoadingPromise) return ffmpegLoadingPromise;

  ffmpegLoadingPromise = (async () => {
    const [{ FFmpeg: FFmpegClass }, coreAssetMod, wasmAssetMod] = await Promise.all([
      import('@ffmpeg/ffmpeg'),
      import('@ffmpeg/core?url'),
      import('@ffmpeg/core/wasm?url'),
    ]);

    const ffmpeg = new FFmpegClass();
    if (onProgress) {
      ffmpeg.on('progress', ({ progress }) => {
        if (Number.isFinite(progress)) {
          onProgress(Math.max(0, Math.min(1, progress)));
        }
      });
    }

    const coreURL = new URL(coreAssetMod.default, window.location.href).href;
    const wasmURL = new URL(wasmAssetMod.default, window.location.href).href;
    onProgress?.(0, 'Loading local FFmpeg WASM engine (~30 MB, cached offline after first use)…');
    await ffmpeg.load({ coreURL, wasmURL });
    ffmpegSingleton = ffmpeg;
    return ffmpeg;
  })().catch((err) => {
    ffmpegLoadingPromise = null;
    ffmpegSingleton = null;
    throw err;
  });

  return ffmpegLoadingPromise;
}

/** Shuts FFmpeg down to free its memory; the next call to getFFmpeg starts it again. */
export function releaseFFmpeg(): void {
  ffmpegSingleton?.terminate();
  ffmpegSingleton = null;
  ffmpegLoadingPromise = null;
}

/** FFmpeg WebAssembly holds the whole file inside a 2 GB address space. */
const MAX_INPUT_BYTES = 1.5 * 1024 ** 3;

export async function fileToUint8Array(file: File | Blob): Promise<Uint8Array> {
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('This file is over 1.5 GB, which is too large to open in the browser. Split it first.');
  }
  return new Uint8Array(await file.arrayBuffer());
}

export function getExtension(filename: string, fallback = 'mp4'): string {
  const idx = filename.lastIndexOf('.');
  if (idx === -1 || idx === filename.length - 1) return fallback;
  return filename.slice(idx + 1).toLowerCase().replace(/[^a-z0-9]/g, '') || fallback;
}

/* ------------------------------------------------------------------ */
/* Pure FFmpeg argument & filter builders (unit-tested offline)       */
/* ------------------------------------------------------------------ */

/**
 * Chains FFmpeg `atempo` filters cleanly for arbitrary rates (FFmpeg requires 0.5 <= atempo <= 2.0 per node).
 */
export function buildAtempoFilter(rate: number): string {
  const safe = Math.max(0.25, Math.min(4, rate));
  const chain: string[] = [];
  let rem = safe;
  while (rem > 2.0001) {
    chain.push('atempo=2.0');
    rem /= 2;
  }
  while (rem < 0.4999) {
    chain.push('atempo=0.5');
    rem /= 0.5;
  }
  chain.push(`atempo=${rem.toFixed(4).replace(/\.?0+$/, '')}`);
  return chain.join(',');
}

export function buildTrimArgs(
  inputName: string,
  outputName: string,
  startSec: number,
  endSec: number,
  reencode = false,
): string[] {
  const start = Math.max(0, startSec).toFixed(3);
  const end = Math.max(Number(start) + 0.05, endSec).toFixed(3);
  const base = ['-ss', start, '-to', end, '-i', inputName];
  if (reencode) {
    return [...base, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-c:a', 'aac', outputName];
  }
  return [...base, '-c', 'copy', outputName];
}

export function buildCropFilter(w: number, h: number, x: number, y: number): string {
  const safeW = Math.max(2, Math.round(w) & ~1);
  const safeH = Math.max(2, Math.round(h) & ~1);
  const safeX = Math.max(0, Math.round(x));
  const safeY = Math.max(0, Math.round(y));
  return `crop=${safeW}:${safeH}:${safeX}:${safeY}`;
}

export function buildScaleFilter(width: number, height: number | 'auto'): string {
  const safeW = Math.max(2, Math.round(width) & ~1);
  if (height === 'auto') return `scale=${safeW}:-2`;
  const safeH = Math.max(2, Math.round(height) & ~1);
  return `scale=${safeW}:${safeH}`;
}

export function buildRotateFilter(preset: RotatePreset): string {
  switch (preset) {
    case '90cw':
      return 'transpose=1';
    case '90ccw':
      return 'transpose=2';
    case '180':
      return 'transpose=1,transpose=1';
    case 'hflip':
      return 'hflip';
    case 'vflip':
      return 'vflip';
  }
}

export function parseFfmpegStreamInfo(logText: string): VideoStreamSummary {
  const durMatch = logText.match(/Duration:\s*([0-9:.]+),\s*start:\s*[^,]+,\s*bitrate:\s*([^\r\n]+)/i);
  const videoMatch = logText.match(/Stream\s+#\d+:\d+[^:]*:\s*Video:\s*([^,\r\n]+).*?(\d{2,5}x\d{2,5})([^\r\n]*)/i);
  const fpsMatch = logText.match(/(\d+(?:\.\d+)?)\s*(?:fps|tbr)\b/i);
  const audioMatch = logText.match(/Stream\s+#\d+:\d+[^:]*:\s*Audio:\s*([^\r\n]+)/i);

  return {
    duration: durMatch?.[1] ?? 'Unknown',
    bitrate: durMatch?.[2]?.trim() ?? 'Unknown',
    videoCodec: videoMatch?.[1]?.trim() ?? 'None',
    resolution: videoMatch?.[2] ?? 'Unknown',
    fps: fpsMatch ? `${fpsMatch[1]} fps` : 'Unknown',
    audioCodec: audioMatch?.[1]?.split(',')[0]?.trim() ?? 'None',
    rawLog: logText.trim(),
  };
}

export function containerMimeType(ext: string): string {
  switch (ext.toLowerCase()) {
    case 'mp4':
      return 'video/mp4';
    case 'webm':
      return 'video/webm';
    case 'mov':
      return 'video/quicktime';
    case 'mkv':
      return 'video/x-matroska';
    case 'avi':
      return 'video/x-msvideo';
    case 'gif':
      return 'image/gif';
    case 'mp3':
      return 'audio/mpeg';
    case 'wav':
      return 'audio/wav';
    case 'm4a':
      return 'audio/mp4';
    case 'ogg':
      return 'audio/ogg';
    case 'flac':
      return 'audio/flac';
    case 'srt':
      return 'application/x-subrip';
    case 'vtt':
      return 'text/vtt';
    default:
      return 'application/octet-stream';
  }
}

/* ------------------------------------------------------------------ */
/* High-level FFmpeg task runners (cleanly delete temp MEMFS files!)  */
/* ------------------------------------------------------------------ */

async function safeUnlink(ffmpeg: FFmpeg, path: string): Promise<void> {
  try {
    await ffmpeg.deleteFile(path);
  } catch {
    // ignore missing temp file
  }
}

/** Plain words for the failures people can act on; null for anything else. */
export function explainFailure(log: string): string | null {
  if (/Invalid data found when processing input|moov atom not found/.test(log)) {
    return 'This file is damaged, or it is not really the format its name says.';
  }
  const kind = /'[^'\n]*:([avs])(?::\d+)?'[^\n]*matches no streams/.exec(log)?.[1];
  if (!kind) return null;
  return `This file has no ${{ a: 'audio', v: 'video', s: 'subtitle' }[kind]} track.`;
}

/** Runs one FFmpeg command over one or more input files and returns its single output file. */
export async function execMediaCommand(
  inputFiles: File[],
  outputExt: string,
  buildArgs: (inputNames: string[], outputName: string) => string[],
  onProgress?: (ratio: number, message?: string) => void,
): Promise<{ data: Uint8Array; mimeType: string; log: string }> {
  const ffmpeg = await getFFmpeg(onProgress);
  const logs: string[] = [];
  const logListener = ({ message }: { message: string }) => {
    logs.push(message);
  };
  const progListener = ({ progress }: { progress: number }) => {
    if (Number.isFinite(progress)) onProgress?.(Math.max(0, Math.min(1, progress)));
  };

  ffmpeg.on('log', logListener);
  ffmpeg.on('progress', progListener);

  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const inputNames = inputFiles.map((file, n) => `in${n}-${id}.${getExtension(file.name, 'mp4')}`);
  const outputName = `out-${id}.${outputExt}`;

  try {
    for (const [n, file] of inputFiles.entries()) {
      await ffmpeg.writeFile(inputNames[n], await fileToUint8Array(file));
    }
    const exitCode = await ffmpeg.exec(buildArgs(inputNames, outputName));
    if (exitCode !== 0) {
      throw new Error(
        explainFailure(logs.join('\n')) ??
          `FFmpeg exited with status ${exitCode}. Last log: ${logs.slice(-4).join(' | ')}`,
      );
    }
    const raw = await ffmpeg.readFile(outputName);
    if (!(raw instanceof Uint8Array)) {
      throw new Error('Unexpected string buffer read from FFmpeg output file.');
    }
    return {
      data: raw,
      mimeType: containerMimeType(outputExt),
      log: logs.join('\n'),
    };
  } finally {
    ffmpeg.off('log', logListener);
    ffmpeg.off('progress', progListener);
    for (const name of [...inputNames, outputName]) await safeUnlink(ffmpeg, name);
  }
}

export function execVideoCommand(
  inputFile: File,
  outputExt: string,
  buildArgs: (inputName: string, outputName: string) => string[],
  onProgress?: (ratio: number, message?: string) => void,
): Promise<{ data: Uint8Array; mimeType: string; log: string }> {
  return execMediaCommand([inputFile], outputExt, ([input], output) => buildArgs(input, output), onProgress);
}

export async function inspectVideoStreams(
  inputFile: File,
  onProgress?: (ratio: number, message?: string) => void,
): Promise<VideoStreamSummary> {
  const ffmpeg = await getFFmpeg(onProgress);
  const logs: string[] = [];
  const logListener = ({ message }: { message: string }) => {
    logs.push(message);
  };
  ffmpeg.on('log', logListener);

  const inputName = `probe-${Date.now()}.${getExtension(inputFile.name, 'mp4')}`;
  try {
    await ffmpeg.writeFile(inputName, await fileToUint8Array(inputFile));
    // Running ffmpeg -i without output exits non-zero after printing full stream metadata
    await ffmpeg.exec(['-i', inputName]);
    return parseFfmpegStreamInfo(logs.join('\n'));
  } finally {
    ffmpeg.off('log', logListener);
    await safeUnlink(ffmpeg, inputName);
  }
}

export async function extractVideoFrames(
  inputFile: File,
  fps: number,
  maxFrames: number,
  format: 'png' | 'jpg',
  onProgress?: (ratio: number, message?: string) => void,
): Promise<Array<{ name: string; data: Uint8Array; mimeType: string }>> {
  const ffmpeg = await getFFmpeg(onProgress);
  const id = `frames-${Date.now()}`;
  const inName = `${id}.${getExtension(inputFile.name, 'mp4')}`;
  const pattern = `${id}-%04d.${format}`;
  const mime = format === 'png' ? 'image/png' : 'image/jpeg';

  const progListener = ({ progress }: { progress: number }) => {
    if (Number.isFinite(progress)) onProgress?.(Math.max(0, Math.min(1, progress)));
  };
  ffmpeg.on('progress', progListener);

  const written: string[] = [inName];
  try {
    await ffmpeg.writeFile(inName, await fileToUint8Array(inputFile));
    const exitCode = await ffmpeg.exec([
      '-i',
      inName,
      '-vf',
      `fps=${Math.max(0.1, fps)}`,
      '-frames:v',
      String(Math.max(1, Math.min(120, maxFrames))),
      ...(format === 'jpg' ? ['-q:v', '2'] : []),
      pattern,
    ]);
    if (exitCode !== 0) {
      throw new Error(`Frame extraction failed (FFmpeg exit ${exitCode}).`);
    }

    const entries = await ffmpeg.listDir('.');
    const matches = entries
      .filter((e) => !e.isDir && e.name.startsWith(`${id}-`) && e.name.endsWith(`.${format}`))
      .sort((a, b) => a.name.localeCompare(b.name));

    const results: Array<{ name: string; data: Uint8Array; mimeType: string }> = [];
    for (let i = 0; i < matches.length; i++) {
      const fName = matches[i].name;
      written.push(fName);
      const raw = await ffmpeg.readFile(fName);
      if (raw instanceof Uint8Array) {
        results.push({
          name: `frame-${String(i + 1).padStart(4, '0')}.${format}`,
          data: raw,
          mimeType: mime,
        });
      }
    }
    return results;
  } finally {
    ffmpeg.off('progress', progListener);
    for (const p of written) await safeUnlink(ffmpeg, p);
  }
}

export async function imagesToGif(
  imageFiles: File[],
  fps: number,
  widthPx: number,
  onProgress?: (ratio: number, message?: string) => void,
): Promise<Uint8Array> {
  if (imageFiles.length === 0) throw new Error('Select at least one image frame.');
  const ffmpeg = await getFFmpeg(onProgress);
  const id = `imggif-${Date.now()}`;
  const outName = `${id}.gif`;
  const written: string[] = [outName];

  try {
    // Normalize every image onto an offscreen canvas PNG so heterogeneous formats & sizes stitch seamlessly
    let targetW = Math.max(64, Math.round(widthPx) & ~1);
    let targetH = targetW;

    for (let i = 0; i < imageFiles.length; i++) {
      const bmp = await createImageBitmap(imageFiles[i]);
      try {
        if (i === 0) {
          const aspect = bmp.height / Math.max(1, bmp.width);
          targetH = Math.max(64, Math.round(targetW * aspect) & ~1);
        }
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('2D canvas unavailable for frame normalization.');
        ctx.drawImage(bmp, 0, 0, targetW, targetH);
        const pngBlob = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG frame encoding failed.'))), 'image/png'),
        );
        const frameName = `${id}-${String(i + 1).padStart(4, '0')}.png`;
        written.push(frameName);
        await ffmpeg.writeFile(frameName, await fileToUint8Array(pngBlob));
      } finally {
        bmp.close();
      }
    }

    const exitCode = await ffmpeg.exec([
      '-framerate',
      String(Math.max(1, Math.min(30, fps))),
      '-i',
      `${id}-%04d.png`,
      '-vf',
      'split[s0][s1];[s0]palettegen=max_colors=256[p];[s1][p]paletteuse=dither=bayer',
      outName,
    ]);
    if (exitCode !== 0) throw new Error(`FFmpeg image-to-GIF failed (exit ${exitCode}).`);

    const raw = await ffmpeg.readFile(outName);
    if (!(raw instanceof Uint8Array)) throw new Error('Unexpected FFmpeg GIF output.');
    return raw;
  } finally {
    for (const p of written) await safeUnlink(ffmpeg, p);
  }
}

export async function renderThumbnailContactSheet(
  frames: Array<{ data: Uint8Array; mimeType: string }>,
  columns = 3,
): Promise<Blob> {
  if (frames.length === 0) throw new Error('No extracted frames to stitch.');
  const bitmaps: ImageBitmap[] = [];
  try {
    for (const f of frames) {
      const blob = new Blob([f.data.slice()], { type: f.mimeType });
      bitmaps.push(await createImageBitmap(blob));
    }
    const cols = Math.max(1, Math.min(columns, bitmaps.length));
    const rows = Math.ceil(bitmaps.length / cols);
    const cellW = 360;
    const cellH = Math.max(120, Math.round((cellW * bitmaps[0].height) / Math.max(1, bitmaps[0].width)));
    const pad = 16;
    const canvas = document.createElement('canvas');
    canvas.width = cols * cellW + (cols + 1) * pad;
    canvas.height = rows * cellH + (rows + 1) * pad;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    bitmaps.forEach((bmp, i) => {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const x = pad + c * (cellW + pad);
      const y = pad + r * (cellH + pad);
      ctx.drawImage(bmp, x, y, cellW, cellH);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.fillRect(x + 8, y + cellH - 28, 44, 20);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(`#${i + 1}`, x + 16, y + cellH - 14);
    });

    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Contact sheet export failed.'))), 'image/png'),
    );
  } finally {
    bitmaps.forEach((b) => b.close());
  }
}

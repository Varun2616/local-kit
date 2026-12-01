/**
 * Client-side PCM DSP, Web Audio decoding, synthesis, spectrogram FFT, and WAV encoding engine.
 * Designed so all core DSP math runs as pure TypeScript over Float32Array channels (offline & testable),
 * while browser decoding/recording use Web Audio API and MediaRecorder.
 */

export interface PcmAudio {
  sampleRate: number;
  channels: Float32Array[];
}

export interface AudioInspection {
  sampleRate: number;
  channelCount: number;
  frameCount: number;
  durationSec: number;
  peakLinear: number;
  peakDbfs: number;
  rmsLinear: number;
  rmsDbfs: number;
  dcOffset: number;
  crestFactorDb: number;
  clippedSamples: number;
  estimatedWavBytes: number;
}

export type FadeCurve = 'linear' | 'sine' | 'exponential';
export type MonoMode = 'average' | 'left' | 'right' | 'mid' | 'side';
export type WaveformShape = 'sine' | 'square' | 'sawtooth' | 'triangle';
export type NoiseColor = 'white' | 'pink' | 'brown' | 'blue';

export const DTMF_MATRIX: Record<string, [number, number]> = {
  '1': [697, 1209],
  '2': [697, 1336],
  '3': [697, 1477],
  A: [697, 1633],
  '4': [770, 1209],
  '5': [770, 1336],
  '6': [770, 1477],
  B: [770, 1633],
  '7': [852, 1209],
  '8': [852, 1336],
  '9': [852, 1477],
  C: [852, 1633],
  '*': [941, 1209],
  '0': [941, 1336],
  '#': [941, 1477],
  D: [941, 1633],
};

export function dbToLinear(db: number): number {
  return Math.pow(10, db / 20);
}

export function linearToDb(lin: number): number {
  if (lin <= 1e-10) return -120;
  return 20 * Math.log10(lin);
}

export function clampSample(x: number): number {
  if (x > 1) return 1;
  if (x < -1) return -1;
  return x;
}

export function clonePcm(pcm: PcmAudio): PcmAudio {
  return {
    sampleRate: pcm.sampleRate,
    channels: pcm.channels.map((ch) => new Float32Array(ch)),
  };
}

export function trimPcm(pcm: PcmAudio, startSec: number, endSec: number): PcmAudio {
  const total = pcm.channels[0]?.length ?? 0;
  const s = Math.max(0, Math.min(total, Math.floor(startSec * pcm.sampleRate)));
  const e = Math.max(s, Math.min(total, Math.floor(endSec * pcm.sampleRate)));
  return {
    sampleRate: pcm.sampleRate,
    channels: pcm.channels.map((ch) => ch.slice(s, e)),
  };
}

function fadeEnvelope(t: number, curve: FadeCurve): number {
  const u = Math.max(0, Math.min(1, t));
  if (curve === 'sine') return Math.sin((u * Math.PI) / 2);
  if (curve === 'exponential') return u === 0 ? 0 : Math.pow(u, 2.2);
  return u;
}

export function fadePcm(
  pcm: PcmAudio,
  fadeInSec: number,
  fadeOutSec: number,
  curve: FadeCurve = 'sine',
): PcmAudio {
  const inFrames = Math.max(0, Math.floor(fadeInSec * pcm.sampleRate));
  const outFrames = Math.max(0, Math.floor(fadeOutSec * pcm.sampleRate));
  const channels = pcm.channels.map((ch) => {
    const out = new Float32Array(ch);
    const n = out.length;
    const actualIn = Math.min(inFrames, n);
    for (let i = 0; i < actualIn; i++) {
      out[i] *= fadeEnvelope(i / Math.max(1, actualIn), curve);
    }
    const actualOut = Math.min(outFrames, n);
    const startOut = n - actualOut;
    for (let i = 0; i < actualOut; i++) {
      out[startOut + i] *= fadeEnvelope(1 - i / Math.max(1, actualOut), curve);
    }
    return out;
  });
  return { sampleRate: pcm.sampleRate, channels };
}

export function gainPcm(pcm: PcmAudio, gainDb: number, softLimit = true): PcmAudio {
  const mult = dbToLinear(gainDb);
  return {
    sampleRate: pcm.sampleRate,
    channels: pcm.channels.map((ch) => {
      const out = new Float32Array(ch.length);
      for (let i = 0; i < ch.length; i++) {
        const v = ch[i] * mult;
        out[i] = softLimit ? Math.tanh(v) : clampSample(v);
      }
      return out;
    }),
  };
}

export function normalizePcm(
  pcm: PcmAudio,
  mode: 'peak' | 'rms',
  targetDbfs: number,
): { audio: PcmAudio; appliedDb: number } {
  const info = inspectPcm(pcm);
  const currentDb = mode === 'peak' ? info.peakDbfs : info.rmsDbfs;
  if (currentDb <= -119) {
    return { audio: clonePcm(pcm), appliedDb: 0 };
  }
  let deltaDb = targetDbfs - currentDb;
  if (mode === 'rms') {
    const maxSafeDelta = -0.2 - info.peakDbfs;
    if (deltaDb > maxSafeDelta) deltaDb = maxSafeDelta;
  }
  const mult = dbToLinear(deltaDb);
  const audio: PcmAudio = {
    sampleRate: pcm.sampleRate,
    channels: pcm.channels.map((ch) => {
      const out = new Float32Array(ch.length);
      for (let i = 0; i < ch.length; i++) {
        out[i] = clampSample(ch[i] * mult);
      }
      return out;
    }),
  };
  return { audio, appliedDb: deltaDb };
}

export function reversePcm(pcm: PcmAudio): PcmAudio {
  return {
    sampleRate: pcm.sampleRate,
    channels: pcm.channels.map((ch) => {
      const out = new Float32Array(ch.length);
      const last = ch.length - 1;
      for (let i = 0; i < ch.length; i++) {
        out[i] = ch[last - i];
      }
      return out;
    }),
  };
}

export function stereoToMonoPcm(pcm: PcmAudio, mode: MonoMode = 'average'): PcmAudio {
  const ch0 = pcm.channels[0] ?? new Float32Array(0);
  const ch1 = pcm.channels[1] ?? ch0;
  const n = ch0.length;
  const mono = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const l = ch0[i];
    const r = ch1[i];
    if (mode === 'left') mono[i] = l;
    else if (mode === 'right') mono[i] = r;
    else if (mode === 'side') mono[i] = clampSample((l - r) * 0.5);
    else mono[i] = clampSample((l + r) * 0.5);
  }
  return { sampleRate: pcm.sampleRate, channels: [mono] };
}

function resampleChannelLinear(src: Float32Array, targetFrames: number): Float32Array {
  if (src.length === 0 || targetFrames <= 0) return new Float32Array(0);
  if (src.length === targetFrames) return new Float32Array(src);
  const out = new Float32Array(targetFrames);
  const ratio = (src.length - 1) / Math.max(1, targetFrames - 1);
  for (let i = 0; i < targetFrames; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = src[idx];
    const s1 = src[Math.min(src.length - 1, idx + 1)];
    out[i] = s0 + (s1 - s0) * frac;
  }
  return out;
}

export function resamplePcm(pcm: PcmAudio, targetSampleRate: number): PcmAudio {
  if (pcm.sampleRate === targetSampleRate) return clonePcm(pcm);
  const srcFrames = pcm.channels[0]?.length ?? 0;
  const targetFrames = Math.max(1, Math.round((srcFrames * targetSampleRate) / pcm.sampleRate));
  return {
    sampleRate: targetSampleRate,
    channels: pcm.channels.map((ch) => resampleChannelLinear(ch, targetFrames)),
  };
}

export function joinPcm(clips: PcmAudio[], gapSec = 0, crossfadeSec = 0): PcmAudio {
  if (clips.length === 0) return { sampleRate: 44100, channels: [new Float32Array(0)] };
  const sampleRate = clips[0].sampleRate;
  const channelCount = Math.max(...clips.map((c) => c.channels.length));
  const normalized = clips.map((clip) => {
    const resampled = resamplePcm(clip, sampleRate);
    if (resampled.channels.length === channelCount) return resampled;
    const ch0 = resampled.channels[0] ?? new Float32Array(0);
    return {
      sampleRate,
      channels: Array.from({ length: channelCount }, (_, idx) => resampled.channels[idx] ?? new Float32Array(ch0)),
    };
  });

  const gapFrames = Math.max(0, Math.floor(gapSec * sampleRate));
  const xfadeFrames = gapFrames > 0 ? 0 : Math.max(0, Math.floor(crossfadeSec * sampleRate));

  let totalFrames = 0;
  for (let idx = 0; idx < normalized.length; idx++) {
    const len = normalized[idx].channels[0]?.length ?? 0;
    if (idx === 0) {
      totalFrames += len;
    } else if (gapFrames > 0) {
      totalFrames += gapFrames + len;
    } else {
      const prevLen = normalized[idx - 1].channels[0]?.length ?? 0;
      const actualXfade = Math.min(xfadeFrames, prevLen, len);
      totalFrames += len - actualXfade;
    }
  }

  const outChannels = Array.from({ length: channelCount }, () => new Float32Array(totalFrames));
  let cursor = 0;
  for (let idx = 0; idx < normalized.length; idx++) {
    const clip = normalized[idx];
    const len = clip.channels[0]?.length ?? 0;
    if (idx === 0) {
      for (let c = 0; c < channelCount; c++) outChannels[c].set(clip.channels[c], 0);
      cursor = len;
      continue;
    }
    if (gapFrames > 0) {
      cursor += gapFrames;
      for (let c = 0; c < channelCount; c++) outChannels[c].set(clip.channels[c], cursor);
      cursor += len;
    } else {
      const prevLen = normalized[idx - 1].channels[0]?.length ?? 0;
      const actualXfade = Math.min(xfadeFrames, prevLen, len);
      const overlapStart = cursor - actualXfade;
      for (let c = 0; c < channelCount; c++) {
        const dst = outChannels[c];
        const src = clip.channels[c];
        for (let i = 0; i < actualXfade; i++) {
          const w = i / Math.max(1, actualXfade);
          dst[overlapStart + i] = dst[overlapStart + i] * (1 - w) + src[i] * w;
        }
        if (len > actualXfade) {
          dst.set(src.subarray(actualXfade), cursor);
        }
      }
      cursor += len - actualXfade;
    }
  }

  return { sampleRate, channels: outChannels };
}

export function removeSilencePcm(
  pcm: PcmAudio,
  thresholdDb = -40,
  minSilenceMs = 300,
  paddingMs = 40,
): { audio: PcmAudio; removedSec: number; keptRegions: number } {
  const n = pcm.channels[0]?.length ?? 0;
  if (n === 0) return { audio: clonePcm(pcm), removedSec: 0, keptRegions: 0 };
  const threshold = dbToLinear(thresholdDb);
  const windowSize = Math.max(64, Math.floor(pcm.sampleRate * 0.02));
  const minSilenceFrames = Math.max(windowSize, Math.floor((minSilenceMs / 1000) * pcm.sampleRate));
  const padFrames = Math.floor((paddingMs / 1000) * pcm.sampleRate);

  const activeMask = new Uint8Array(n);
  for (let start = 0; start < n; start += windowSize) {
    const end = Math.min(n, start + windowSize);
    let peak = 0;
    for (let c = 0; c < pcm.channels.length; c++) {
      const ch = pcm.channels[c];
      for (let i = start; i < end; i++) {
        const abs = Math.abs(ch[i]);
        if (abs > peak) peak = abs;
      }
    }
    if (peak >= threshold) {
      const pStart = Math.max(0, start - padFrames);
      const pEnd = Math.min(n, end + padFrames);
      activeMask.fill(1, pStart, pEnd);
    }
  }

  // Fill short silent gaps shorter than minSilenceFrames
  let i = 0;
  while (i < n) {
    if (activeMask[i] === 0) {
      let j = i;
      while (j < n && activeMask[j] === 0) j++;
      if (j - i < minSilenceFrames) {
        activeMask.fill(1, i, j);
      }
      i = j;
    } else {
      i++;
    }
  }

  let keptFrames = 0;
  let keptRegions = 0;
  for (let k = 0; k < n; k++) {
    if (activeMask[k] === 1) {
      keptFrames++;
      if (k === 0 || activeMask[k - 1] === 0) keptRegions++;
    }
  }

  if (keptFrames === 0) {
    return {
      audio: { sampleRate: pcm.sampleRate, channels: pcm.channels.map(() => new Float32Array(0)) },
      removedSec: n / pcm.sampleRate,
      keptRegions: 0,
    };
  }

  const outChannels = pcm.channels.map(() => new Float32Array(keptFrames));
  let writePos = 0;
  for (let k = 0; k < n; k++) {
    if (activeMask[k] === 1) {
      for (let c = 0; c < pcm.channels.length; c++) {
        outChannels[c][writePos] = pcm.channels[c][k];
      }
      writePos++;
    }
  }

  return {
    audio: { sampleRate: pcm.sampleRate, channels: outChannels },
    removedSec: (n - keptFrames) / pcm.sampleRate,
    keptRegions,
  };
}

/**
 * Tape-style speed change (changes both speed and pitch together).
 */
export function speedPcm(pcm: PcmAudio, rate: number): PcmAudio {
  const safeRate = Math.max(0.25, Math.min(4, rate));
  const srcFrames = pcm.channels[0]?.length ?? 0;
  const targetFrames = Math.max(1, Math.round(srcFrames / safeRate));
  return {
    sampleRate: pcm.sampleRate,
    channels: pcm.channels.map((ch) => resampleChannelLinear(ch, targetFrames)),
  };
}

/**
 * Hann-windowed WSOLA time-stretching preserving pitch.
 * tempoMultiplier > 1 speeds up (shorter duration); < 1 slows down (longer duration).
 */
function wsolaStretchChannel(src: Float32Array, tempoMultiplier: number, sampleRate: number): Float32Array {
  if (src.length === 0 || Math.abs(tempoMultiplier - 1) < 1e-4) return new Float32Array(src);
  const winLen = Math.max(256, Math.min(2048, Math.round(sampleRate * 0.04) & ~1));
  const synHop = winLen >> 1;
  const anaHop = Math.max(16, Math.round(synHop * tempoMultiplier));
  const searchRadius = Math.max(16, winLen >> 3);

  const hann = new Float32Array(winLen);
  for (let i = 0; i < winLen; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (winLen - 1)));
  }

  const estOutFrames = Math.max(1, Math.round(src.length / tempoMultiplier));
  const out = new Float32Array(estOutFrames + winLen);
  const weight = new Float32Array(estOutFrames + winLen);

  let inPos = 0;
  let outPos = 0;

  while (outPos < estOutFrames && inPos < src.length) {
    let bestOffset = 0;
    if (outPos > 0) {
      let bestCorr = -Infinity;
      const minOff = Math.max(-searchRadius, -inPos);
      const maxOff = Math.min(searchRadius, src.length - 1 - inPos);
      const overlap = synHop;
      for (let off = minOff; off <= maxOff; off += 4) {
        let dot = 0;
        let normA = 0;
        let normB = 0;
        for (let k = 0; k < overlap && outPos + k < out.length && inPos + off + k < src.length; k += 2) {
          const a = out[outPos + k];
          const b = src[inPos + off + k];
          dot += a * b;
          normA += a * a;
          normB += b * b;
        }
        const denom = Math.sqrt(normA * normB) + 1e-9;
        const score = dot / denom;
        if (score > bestCorr) {
          bestCorr = score;
          bestOffset = off;
        }
      }
    }

    const alignedIn = Math.max(0, inPos + bestOffset);
    for (let i = 0; i < winLen && alignedIn + i < src.length && outPos + i < out.length; i++) {
      const w = hann[i];
      out[outPos + i] += src[alignedIn + i] * w;
      weight[outPos + i] += w;
    }

    inPos += anaHop;
    outPos += synHop;
  }

  const trimmed = new Float32Array(estOutFrames);
  for (let i = 0; i < estOutFrames; i++) {
    trimmed[i] = weight[i] > 1e-6 ? clampSample(out[i] / weight[i]) : 0;
  }
  return trimmed;
}

export function tempoShiftPcm(pcm: PcmAudio, tempoMultiplier: number): PcmAudio {
  const safeTempo = Math.max(0.4, Math.min(2.5, tempoMultiplier));
  return {
    sampleRate: pcm.sampleRate,
    channels: pcm.channels.map((ch) => wsolaStretchChannel(ch, safeTempo, pcm.sampleRate)),
  };
}

/**
 * Shifts pitch by `semitones` while preserving original duration using WSOLA + resampling.
 */
export function pitchShiftPcm(pcm: PcmAudio, semitones: number): PcmAudio {
  if (Math.abs(semitones) < 1e-3) return clonePcm(pcm);
  const pitchFactor = Math.pow(2, semitones / 12);
  // 1) Resample by pitchFactor (shifts pitch by semitones AND changes length by 1/pitchFactor)
  const srcFrames = pcm.channels[0]?.length ?? 0;
  const shiftedFrames = Math.max(1, Math.round(srcFrames / pitchFactor));
  // 2) WSOLA stretch with tempoMultiplier = 1/pitchFactor restores original duration at shifted pitch!
  return {
    sampleRate: pcm.sampleRate,
    channels: pcm.channels.map((ch) => {
      const resampled = resampleChannelLinear(ch, shiftedFrames);
      const stretched = wsolaStretchChannel(resampled, 1 / pitchFactor, pcm.sampleRate);
      if (stretched.length === srcFrames) return stretched;
      const exact = new Float32Array(srcFrames);
      exact.set(stretched.subarray(0, Math.min(srcFrames, stretched.length)));
      return exact;
    }),
  };
}

export function inspectPcm(pcm: PcmAudio): AudioInspection {
  const frameCount = pcm.channels[0]?.length ?? 0;
  const channelCount = pcm.channels.length;
  let peakLinear = 0;
  let sumSq = 0;
  let sum = 0;
  let clippedSamples = 0;
  const totalSamples = frameCount * channelCount;

  for (let c = 0; c < channelCount; c++) {
    const ch = pcm.channels[c];
    for (let i = 0; i < frameCount; i++) {
      const s = ch[i];
      const abs = Math.abs(s);
      if (abs > peakLinear) peakLinear = abs;
      if (abs >= 0.999) clippedSamples++;
      sum += s;
      sumSq += s * s;
    }
  }

  const rmsLinear = totalSamples > 0 ? Math.sqrt(sumSq / totalSamples) : 0;
  const peakDbfs = linearToDb(peakLinear);
  const rmsDbfs = linearToDb(rmsLinear);
  const dcOffset = totalSamples > 0 ? sum / totalSamples : 0;
  const crestFactorDb = rmsLinear > 1e-10 ? peakDbfs - rmsDbfs : 0;

  return {
    sampleRate: pcm.sampleRate,
    channelCount,
    frameCount,
    durationSec: pcm.sampleRate > 0 ? frameCount / pcm.sampleRate : 0,
    peakLinear,
    peakDbfs,
    rmsLinear,
    rmsDbfs,
    dcOffset,
    crestFactorDb,
    clippedSamples,
    estimatedWavBytes: 44 + totalSamples * 2,
  };
}

export function encodeWav(pcm: PcmAudio, bitDepth: 16 | 24 | 32 = 16): Uint8Array {
  const channels = pcm.channels;
  const numChannels = Math.max(1, channels.length);
  const numFrames = channels[0]?.length ?? 0;
  const bytesPerSample = bitDepth / 8;
  const blockAlign = numChannels * bytesPerSample;
  const dataBytes = numFrames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, bitDepth === 32 ? 3 : 1, true); // 1 = PCM int, 3 = IEEE float32
  view.setUint16(22, numChannels, true);
  view.setUint32(24, pcm.sampleRate, true);
  view.setUint32(28, pcm.sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = clampSample(channels[c]?.[i] ?? 0);
      if (bitDepth === 16) {
        const val = sample < 0 ? Math.round(sample * 32768) : Math.round(sample * 32767);
        view.setInt16(offset, Math.max(-32768, Math.min(32767, val)), true);
        offset += 2;
      } else if (bitDepth === 24) {
        const val = Math.round(sample * 8388607);
        const clamped = Math.max(-8388608, Math.min(8388607, val));
        view.setUint8(offset, clamped & 0xff);
        view.setUint8(offset + 1, (clamped >> 8) & 0xff);
        view.setUint8(offset + 2, (clamped >> 16) & 0xff);
        offset += 3;
      } else {
        view.setFloat32(offset, sample, true);
        offset += 4;
      }
    }
  }

  return new Uint8Array(buffer);
}

export function computeWaveformPeaks(pcm: PcmAudio, bucketCount = 180): Array<{ min: number; max: number }> {
  const ch0 = pcm.channels[0] ?? new Float32Array(0);
  const ch1 = pcm.channels[1];
  const n = ch0.length;
  if (n === 0 || bucketCount <= 0) return [];
  const step = Math.max(1, Math.floor(n / bucketCount));
  const peaks: Array<{ min: number; max: number }> = [];
  for (let b = 0; b < bucketCount; b++) {
    const start = Math.floor((b * n) / bucketCount);
    const end = Math.min(n, Math.max(start + 1, Math.floor(((b + 1) * n) / bucketCount)));
    const stride = Math.max(1, Math.floor(step / 64));
    let min = 1;
    let max = -1;
    for (let i = start; i < end; i += stride) {
      const v = ch1 ? (ch0[i] + ch1[i]) * 0.5 : ch0[i];
      if (v < min) min = v;
      if (v > max) max = v;
    }
    if (min > max) {
      min = 0;
      max = 0;
    }
    peaks.push({ min, max });
  }
  return peaks;
}

/** In-place radix-2 Cooley-Tukey FFT on power-of-2 length arrays. */
function fftRadix2(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    while (j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const angle = (-2 * Math.PI) / len;
    const wlenRe = Math.cos(angle);
    const wlenIm = Math.sin(angle);
    for (let i = 0; i < n; i += len) {
      let wRe = 1;
      let wIm = 0;
      const half = len >> 1;
      for (let j = 0; j < half; j++) {
        const uRe = re[i + j];
        const uIm = im[i + j];
        const vRe = re[i + j + half] * wRe - im[i + j + half] * wIm;
        const vIm = re[i + j + half] * wIm + im[i + j + half] * wRe;
        re[i + j] = uRe + vRe;
        im[i + j] = uIm + vIm;
        re[i + j + half] = uRe - vRe;
        im[i + j + half] = uIm - vIm;
        const nextWRe = wRe * wlenRe - wIm * wlenIm;
        wIm = wRe * wlenIm + wIm * wlenRe;
        wRe = nextWRe;
      }
    }
  }
}

export interface SpectrogramData {
  columns: number;
  bins: number;
  /** Column-major magnitude values in dB clamped to [-90, 0]. */
  dbValues: Float32Array;
  maxFreqHz: number;
  durationSec: number;
}

export function computeSpectrogram(pcm: PcmAudio, fftSize = 1024, maxColumns = 240): SpectrogramData {
  const mono = stereoToMonoPcm(pcm, 'average').channels[0];
  const n = mono.length;
  const bins = fftSize >> 1;
  if (n < fftSize) {
    return {
      columns: 0,
      bins,
      dbValues: new Float32Array(0),
      maxFreqHz: pcm.sampleRate / 2,
      durationSec: n / pcm.sampleRate,
    };
  }
  const hann = new Float32Array(fftSize);
  for (let i = 0; i < fftSize; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (fftSize - 1)));
  }

  const columns = Math.min(maxColumns, Math.max(1, Math.floor((n - fftSize) / (fftSize >> 2)) + 1));
  const hop = columns > 1 ? Math.floor((n - fftSize) / (columns - 1)) : 1;
  const dbValues = new Float32Array(columns * bins);
  const re = new Float32Array(fftSize);
  const im = new Float32Array(fftSize);

  for (let col = 0; col < columns; col++) {
    const start = col * hop;
    for (let i = 0; i < fftSize; i++) {
      re[i] = mono[start + i] * hann[i];
      im[i] = 0;
    }
    fftRadix2(re, im);
    const colOffset = col * bins;
    for (let b = 0; b < bins; b++) {
      const mag = Math.sqrt(re[b] * re[b] + im[b] * im[b]) / (fftSize * 0.5);
      const db = Math.max(-90, Math.min(0, linearToDb(mag)));
      dbValues[colOffset + b] = db;
    }
  }

  return {
    columns,
    bins,
    dbValues,
    maxFreqHz: pcm.sampleRate / 2,
    durationSec: n / pcm.sampleRate,
  };
}

/* ------------------------------------------------------------------ */
/* Pure PCM synthesis generators                                       */
/* ------------------------------------------------------------------ */

function sampleWaveform(shape: WaveformShape, phase: number): number {
  const p = phase - Math.floor(phase);
  if (shape === 'square') return p < 0.5 ? 1 : -1;
  if (shape === 'sawtooth') return 2 * p - 1;
  if (shape === 'triangle') return 1 - 4 * Math.abs(p - 0.5);
  return Math.sin(2 * Math.PI * p);
}

export function generateTonePcm(
  frequencyHz: number,
  durationSec: number,
  shape: WaveformShape = 'sine',
  gain = 0.5,
  sampleRate = 44100,
): PcmAudio {
  const frames = Math.max(1, Math.round(durationSec * sampleRate));
  const out = new Float32Array(frames);
  let phase = 0;
  const phaseInc = frequencyHz / sampleRate;
  const fadeFrames = Math.min(Math.floor(sampleRate * 0.01), frames >> 2);
  for (let i = 0; i < frames; i++) {
    let env = 1;
    if (i < fadeFrames) env = i / Math.max(1, fadeFrames);
    else if (i >= frames - fadeFrames) env = (frames - 1 - i) / Math.max(1, fadeFrames);
    out[i] = clampSample(sampleWaveform(shape, phase) * gain * env);
    phase += phaseInc;
  }
  return { sampleRate, channels: [out] };
}

export function generateBinauralPcm(
  carrierHz: number,
  beatHz: number,
  durationSec: number,
  gain = 0.4,
  sampleRate = 44100,
): PcmAudio {
  const frames = Math.max(1, Math.round(durationSec * sampleRate));
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);
  const fadeFrames = Math.min(Math.floor(sampleRate * 0.03), frames >> 2);
  const leftFreq = carrierHz;
  const rightFreq = carrierHz + beatHz;
  for (let i = 0; i < frames; i++) {
    let env = 1;
    if (i < fadeFrames) env = i / Math.max(1, fadeFrames);
    else if (i >= frames - fadeFrames) env = (frames - 1 - i) / Math.max(1, fadeFrames);
    const t = i / sampleRate;
    left[i] = clampSample(Math.sin(2 * Math.PI * leftFreq * t) * gain * env);
    right[i] = clampSample(Math.sin(2 * Math.PI * rightFreq * t) * gain * env);
  }
  return { sampleRate, channels: [left, right] };
}

export function generateSweepPcm(
  startHz: number,
  endHz: number,
  durationSec: number,
  curve: 'linear' | 'logarithmic' = 'logarithmic',
  gain = 0.5,
  sampleRate = 44100,
): PcmAudio {
  const frames = Math.max(1, Math.round(durationSec * sampleRate));
  const out = new Float32Array(frames);
  const fadeFrames = Math.min(Math.floor(sampleRate * 0.015), frames >> 2);
  const f0 = Math.max(1, startHz);
  const f1 = Math.max(1, endHz);
  let phase = 0;

  for (let i = 0; i < frames; i++) {
    const u = i / Math.max(1, frames - 1);
    const freq =
      curve === 'logarithmic' && f0 > 0 && f1 > 0
        ? f0 * Math.pow(f1 / f0, u)
        : f0 + (f1 - f0) * u;
    phase += (2 * Math.PI * freq) / sampleRate;
    let env = 1;
    if (i < fadeFrames) env = i / Math.max(1, fadeFrames);
    else if (i >= frames - fadeFrames) env = (frames - 1 - i) / Math.max(1, fadeFrames);
    out[i] = clampSample(Math.sin(phase) * gain * env);
  }
  return { sampleRate, channels: [out] };
}

export function generateNoisePcm(
  color: NoiseColor,
  durationSec: number,
  gain = 0.35,
  sampleRate = 44100,
): PcmAudio {
  const frames = Math.max(1, Math.round(durationSec * sampleRate));
  const out = new Float32Array(frames);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  let brownLast = 0;
  let prevWhite = 0;

  for (let i = 0; i < frames; i++) {
    const white = Math.random() * 2 - 1;
    let sample = white;
    if (color === 'pink') {
      // Paul Kellet refined pink noise filter
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      sample = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.14;
      b6 = white * 0.115926;
    } else if (color === 'brown') {
      brownLast = (brownLast + 0.02 * white) / 1.02;
      sample = brownLast * 3.5;
    } else if (color === 'blue') {
      sample = (white - prevWhite) * 0.6;
      prevWhite = white;
    }
    out[i] = clampSample(sample * gain);
  }
  return { sampleRate, channels: [out] };
}

export function generateDtmfPcm(
  sequence: string,
  toneMs = 180,
  gapMs = 80,
  gain = 0.45,
  sampleRate = 44100,
): PcmAudio {
  const chars = sequence
    .toUpperCase()
    .split('')
    .filter((ch) => ch in DTMF_MATRIX);
  if (chars.length === 0) return { sampleRate, channels: [new Float32Array(0)] };
  const toneFrames = Math.max(64, Math.floor((toneMs / 1000) * sampleRate));
  const gapFrames = Math.max(0, Math.floor((gapMs / 1000) * sampleRate));
  const totalFrames = chars.length * toneFrames + (chars.length - 1) * gapFrames;
  const out = new Float32Array(totalFrames);
  const fade = Math.min(Math.floor(sampleRate * 0.006), toneFrames >> 2);

  let cursor = 0;
  chars.forEach((ch, idx) => {
    const [f1, f2] = DTMF_MATRIX[ch];
    for (let i = 0; i < toneFrames; i++) {
      let env = 1;
      if (i < fade) env = i / Math.max(1, fade);
      else if (i >= toneFrames - fade) env = (toneFrames - 1 - i) / Math.max(1, fade);
      const t = i / sampleRate;
      const sig = 0.5 * (Math.sin(2 * Math.PI * f1 * t) + Math.sin(2 * Math.PI * f2 * t));
      out[cursor + i] = clampSample(sig * gain * env);
    }
    cursor += toneFrames;
    if (idx < chars.length - 1) cursor += gapFrames;
  });

  return { sampleRate, channels: [out] };
}

export function generateMetronomeTrackPcm(
  bpm: number,
  beatsPerBar: number,
  bars: number,
  sampleRate = 44100,
): PcmAudio {
  const safeBpm = Math.max(30, Math.min(300, bpm));
  const totalBeats = Math.max(1, Math.round(beatsPerBar * bars));
  const beatSamples = Math.round((60 / safeBpm) * sampleRate);
  const out = new Float32Array(totalBeats * beatSamples);
  const clickLen = Math.min(beatSamples, Math.floor(sampleRate * 0.045));

  for (let b = 0; b < totalBeats; b++) {
    const accented = b % Math.max(1, beatsPerBar) === 0;
    const freq = accented ? 1200 : 800;
    const amp = accented ? 0.8 : 0.48;
    const start = b * beatSamples;
    for (let i = 0; i < clickLen; i++) {
      const t = i / sampleRate;
      const env = Math.exp(-t * 95);
      out[start + i] = clampSample(Math.sin(2 * Math.PI * freq * t) * amp * env);
    }
  }
  return { sampleRate, channels: [out] };
}

/* ------------------------------------------------------------------ */
/* Browser Web Audio decode / encode helpers                           */
/* ------------------------------------------------------------------ */

export async function decodeAudioFile(file: File): Promise<PcmAudio> {
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) throw new Error('Web Audio API is not supported in this browser.');
  const ctx = new Ctx();
  try {
    const buffer = await file.arrayBuffer();
    const decoded = await ctx.decodeAudioData(buffer);
    const channels: Float32Array[] = [];
    for (let c = 0; c < decoded.numberOfChannels; c++) {
      channels.push(new Float32Array(decoded.getChannelData(c)));
    }
    return { sampleRate: decoded.sampleRate, channels };
  } finally {
    await ctx.close().catch(() => undefined);
  }
}

export async function transcodePcmToRecordedFormat(
  pcm: PcmAudio,
  mimeType: string,
): Promise<{ blob: Blob; mimeType: string }> {
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx || typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported(mimeType)) {
    throw new Error(`${mimeType} recording is not supported in this browser.`);
  }
  const ctx = new Ctx({ sampleRate: pcm.sampleRate });
  const dest = ctx.createMediaStreamDestination();
  const buffer = ctx.createBuffer(pcm.channels.length, pcm.channels[0]?.length ?? 0, pcm.sampleRate);
  pcm.channels.forEach((ch, idx) => buffer.copyToChannel(new Float32Array(ch), idx));

  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.connect(dest);

  const recorder = new MediaRecorder(dest.stream, { mimeType });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  return new Promise<{ blob: Blob; mimeType: string }>((resolve, reject) => {
    recorder.onerror = () => {
      void ctx.close();
      reject(new Error('Audio transcode failed during MediaRecorder capture.'));
    };
    recorder.onstop = () => {
      void ctx.close();
      resolve({ blob: new Blob(chunks, { type: mimeType }), mimeType });
    };
    src.onended = () => {
      if (recorder.state !== 'inactive') recorder.stop();
    };
    recorder.start();
    src.start();
  });
}

export function formatTimeSec(sec: number): string {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = s - mins * 60;
  return `${mins}:${rem.toFixed(2).padStart(5, '0')}`;
}

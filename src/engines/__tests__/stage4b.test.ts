import { describe, expect, it } from 'vitest';
import {
  DTMF_MATRIX,
  computeSpectrogram,
  computeWaveformPeaks,
  encodeWav,
  fadePcm,
  gainPcm,
  generateBinauralPcm,
  generateDtmfPcm,
  generateMetronomeTrackPcm,
  generateNoisePcm,
  generateSweepPcm,
  generateTonePcm,
  inspectPcm,
  joinPcm,
  normalizePcm,
  pitchShiftPcm,
  removeSilencePcm,
  reversePcm,
  speedPcm,
  stereoToMonoPcm,
  tempoShiftPcm,
  trimPcm,
} from '../audio';
import { ALL_TOOLS, IMPLEMENTED_SLUGS } from '../../registry/catalog';
import { renderImplementedTool } from '../../registry/toolRoutes';

const STAGE_4B_SLUGS = [
  'audio-converter',
  'audio-fade',
  'audio-inspector',
  'audio-joiner',
  'audio-pitch',
  'audio-spectrogram',
  'audio-speed',
  'audio-tempo',
  'audio-trimmer',
  'audio-volume',
  'audio-waveform',
  'binaural-beats',
  'dtmf-generator',
  'frequency-sweep',
  'metronome',
  'noise-generator',
  'normalize-audio',
  'remove-silence',
  'reverse-audio',
  'screen-recorder',
  'stereo-to-mono',
  'tone-generator',
  'voice-recorder',
  'webcam-recorder',
];

describe('Stage 4B audio DSP engine & catalog', () => {
  it('reaches at least 532 implemented tools with routes for all 24 audio/recorder tools', () => {
    expect(ALL_TOOLS).toHaveLength(546);
    for (const slug of STAGE_4B_SLUGS) {
      expect(IMPLEMENTED_SLUGS.has(slug), `${slug} not implemented`).toBe(true);
      expect(renderImplementedTool(slug), `${slug} has no route`).not.toBeNull();
    }
    expect(ALL_TOOLS.filter((t) => t.implemented).length).toBeGreaterThanOrEqual(532);
  });

  it('synthesizes tone + encodes valid RIFF WAV header', () => {
    const tone = generateTonePcm(440, 0.25, 'sine', 0.5, 44100);
    const wav = encodeWav(tone, 16);
    const header = String.fromCharCode(wav[0], wav[1], wav[2], wav[3], wav[8], wav[9], wav[10], wav[11]);
    expect(header).toBe('RIFFWAVE');
    expect(wav.byteLength).toBe(44 + tone.channels[0].length * 2);
  });

  it('performs trim, fade, gain, reverse, normalize, and mono fold-down', () => {
    const binaural = generateBinauralPcm(200, 10, 0.5, 0.4, 44100);
    expect(binaural.channels).toHaveLength(2);

    const trimmed = trimPcm(binaural, 0.1, 0.3);
    expect(trimmed.channels[0].length).toBe(Math.round(0.2 * 44100));

    const faded = fadePcm(trimmed, 0.05, 0.05, 'sine');
    expect(Math.abs(faded.channels[0][0])).toBeLessThan(0.01);

    const reversed = reversePcm(trimmed);
    expect(reversed.channels[0][0]).toBeCloseTo(trimmed.channels[0][trimmed.channels[0].length - 1], 5);

    const mono = stereoToMonoPcm(binaural, 'average');
    expect(mono.channels).toHaveLength(1);

    const boosted = gainPcm(mono, 6, true);
    const norm = normalizePcm(boosted, 'peak', -1);
    const info = inspectPcm(norm.audio);
    expect(info.peakDbfs).toBeCloseTo(-1, 0);
  });

  it('joins clips, strips silence, and adjusts speed/tempo/pitch', () => {
    const a = generateTonePcm(440, 0.2, 'sine', 0.5, 22050);
    const silence = { sampleRate: 22050, channels: [new Float32Array(22050)] };
    const b = generateTonePcm(880, 0.2, 'sine', 0.5, 22050);
    const joined = joinPcm([a, silence, b], 0, 0);
    const stripped = removeSilencePcm(joined, -40, 200, 10);
    expect(stripped.removedSec).toBeGreaterThan(0.7);
    expect(stripped.keptRegions).toBe(2);

    const fast = speedPcm(a, 2);
    expect(fast.channels[0].length).toBeCloseTo(a.channels[0].length / 2, -2);

    const stretched = tempoShiftPcm(generateTonePcm(330, 0.6, 'sine', 0.5, 22050), 1.5);
    expect(stretched.channels[0].length).toBeLessThan(Math.round(0.6 * 22050));

    const pitched = pitchShiftPcm(generateTonePcm(330, 0.5, 'sine', 0.5, 22050), 5);
    expect(pitched.channels[0].length).toBe(Math.round(0.5 * 22050));
  });

  it('computes waveform peaks, STFT spectrogram, DTMF, sweep, noise, and metronome tracks', () => {
    const sweep = generateSweepPcm(200, 1200, 0.4, 'logarithmic', 0.5, 22050);
    const peaks = computeWaveformPeaks(sweep, 40);
    expect(peaks).toHaveLength(40);

    const spec = computeSpectrogram(sweep, 512, 30);
    expect(spec.columns).toBeGreaterThan(0);
    expect(spec.bins).toBe(256);

    const dtmf = generateDtmfPcm('12#*A', 100, 50, 0.4, 22050);
    expect(DTMF_MATRIX['5']).toEqual([770, 1336]);
    expect(dtmf.channels[0].length).toBeGreaterThan(0);

    const pink = generateNoisePcm('pink', 0.1, 0.3, 22050);
    expect(pink.channels[0].length).toBe(2205);

    const metro = generateMetronomeTrackPcm(120, 4, 2, 22050);
    expect(metro.channels[0].length).toBe(4 * 2 * Math.round(0.5 * 22050));
  });
});

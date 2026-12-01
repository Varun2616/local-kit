import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FileDropzone } from '../../components/FileDropzone';
import { ResultBar } from '../../components/ResultBar';
import {
  Callout,
  ErrorCallout,
  Grid2,
  NumberField,
  Panel,
  PrimaryButton,
  Segmented,
  SelectField,
  Slider,
  StatGrid,
  Toggle,
} from '../../components/ui/Controls';
import {
  computeSpectrogram,
  computeWaveformPeaks,
  decodeAudioFile,
  encodeWav,
  fadePcm,
  formatTimeSec,
  gainPcm,
  inspectPcm,
  joinPcm,
  normalizePcm,
  pitchShiftPcm,
  removeSilencePcm,
  resamplePcm,
  reversePcm,
  speedPcm,
  stereoToMonoPcm,
  tempoShiftPcm,
  transcodePcmToRecordedFormat,
  trimPcm,
  type FadeCurve,
  type MonoMode,
  type PcmAudio,
} from '../../engines/audio';
import { canvasToBlob, fileBaseName } from '../../engines/image';
import { createDownloadItem, revokeDownloadItems, type DownloadItem } from '../../utils/download';
import { formatBytes } from '../../utils/format';

export type AudioProcMode =
  | 'audio-converter'
  | 'audio-fade'
  | 'audio-inspector'
  | 'audio-joiner'
  | 'audio-pitch'
  | 'audio-spectrogram'
  | 'audio-speed'
  | 'audio-tempo'
  | 'audio-trimmer'
  | 'audio-volume'
  | 'audio-waveform'
  | 'normalize-audio'
  | 'remove-silence'
  | 'reverse-audio'
  | 'stereo-to-mono';

type SpectrogramPalette = 'magma' | 'viridis' | 'cyan';

function paletteRgb(t: number, palette: SpectrogramPalette): [number, number, number] {
  const u = Math.max(0, Math.min(1, t));
  if (palette === 'cyan') {
    return [
      Math.round(12 + u * u * 210),
      Math.round(18 + u * 210),
      Math.round(35 + Math.sqrt(u) * 220),
    ];
  }
  if (palette === 'viridis') {
    return [
      Math.round(68 + (u > 0.5 ? (u - 0.5) * 370 : 0)),
      Math.round(1 + u * 215),
      Math.round(84 + (u < 0.5 ? u * 160 : (1 - u) * 160)),
    ];
  }
  // magma-like
  return [
    Math.round(Math.min(255, u * 1.6 * 255)),
    Math.round(Math.max(0, (u - 0.3) * 1.4) * 235),
    Math.round(Math.min(255, (u < 0.5 ? u * 2 : 1 - (u - 0.5) * 1.2) * 220 + (u > 0.85 ? (u - 0.85) * 800 : 0))),
  ];
}

const WaveformPreviewCanvas: React.FC<{
  pcm: PcmAudio;
  startSec?: number;
  endSec?: number;
  barColor?: string;
  bgColor?: string;
}> = ({ pcm, startSec, endSec, barColor = '#38bdf8', bgColor = '#0f172a' }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const width = 900;
    const height = 160;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, width, height);

    const peaks = computeWaveformPeaks(pcm, 225);
    const midY = height / 2;
    const step = width / Math.max(1, peaks.length);
    ctx.fillStyle = barColor;
    peaks.forEach((p, idx) => {
      const top = midY - p.max * (midY - 10);
      const bottom = midY - p.min * (midY - 10);
      const barH = Math.max(2, bottom - top);
      ctx.fillRect(idx * step + 0.5, top, Math.max(1, step - 1.5), barH);
    });

    const dur = (pcm.channels[0]?.length ?? 0) / Math.max(1, pcm.sampleRate);
    if (dur > 0 && startSec !== undefined && endSec !== undefined) {
      const sX = (startSec / dur) * width;
      const eX = (endSec / dur) * width;
      ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
      ctx.fillRect(0, 0, sX, height);
      ctx.fillRect(eX, 0, Math.max(0, width - eX), height);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sX, 0);
      ctx.lineTo(sX, height);
      ctx.moveTo(eX, 0);
      ctx.lineTo(eX, height);
      ctx.stroke();
    }
  }, [pcm, startSec, endSec, barColor, bgColor]);

  return <canvas ref={ref} className="w-full rounded-lg border border-[var(--border-subtle)]" />;
};

export const AudioProcessingSuite: React.FC<{ mode: AudioProcMode }> = ({ mode }) => {
  const isJoiner = mode === 'audio-joiner';
  const [files, setFiles] = useState<File[]>([]);
  const [pcm, setPcm] = useState<PcmAudio | null>(null);
  const [joinClips, setJoinClips] = useState<Array<{ name: string; pcm: PcmAudio }>>([]);
  const [decoding, setDecoding] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<DownloadItem[]>([]);
  const [previewUrl, setPreviewUrl] = useState('');

  // Shared parameters
  const [bitDepth, setBitDepth] = useState<'16' | '24' | '32'>('16');
  const [targetRate, setTargetRate] = useState<string>('keep');
  const [outputContainer, setOutputContainer] = useState<'wav' | 'webm'>('wav');
  const [fadeInSec, setFadeInSec] = useState(1.5);
  const [fadeOutSec, setFadeOutSec] = useState(2.0);
  const [fadeCurve, setFadeCurve] = useState<FadeCurve>('sine');
  const [gapSec, setGapSec] = useState(0);
  const [crossfadeSec, setCrossfadeSec] = useState(0.25);
  const [semitones, setSemitones] = useState(2);
  const [speedRate, setSpeedRate] = useState(1.25);
  const [tempoRate, setTempoRate] = useState(1.15);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(10);
  const [gainDb, setGainDb] = useState(3);
  const [softLimit, setSoftLimit] = useState(true);
  const [normMode, setNormMode] = useState<'peak' | 'rms'>('peak');
  const [normTargetDb, setNormTargetDb] = useState(-1);
  const [silenceThreshDb, setSilenceThreshDb] = useState(-40);
  const [minSilenceMs, setMinSilenceMs] = useState(350);
  const [paddingMs, setPaddingMs] = useState(40);
  const [monoMode, setMonoMode] = useState<MonoMode>('average');
  const [specPalette, setSpecPalette] = useState<SpectrogramPalette>('magma');
  const [fftSize, setFftSize] = useState<'512' | '1024' | '2048'>('1024');
  const [waveBarColor, setWaveBarColor] = useState('#38bdf8');
  const [waveBgColor, setWaveBgColor] = useState('#0f172a');
  const [waveWidth, setWaveWidth] = useState(1200);
  const [waveHeight, setWaveHeight] = useState(320);

  const specCanvasRef = useRef<HTMLCanvasElement>(null);
  const waveCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => () => revokeDownloadItems(results), [results]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    setError('');
    setResults((prev) => {
      revokeDownloadItems(prev);
      return [];
    });
    if (files.length === 0) {
      setPcm(null);
      setJoinClips([]);
      return;
    }
    let cancelled = false;
    setDecoding(true);
    void (async () => {
      try {
        if (isJoiner) {
          const decoded: Array<{ name: string; pcm: PcmAudio }> = [];
          for (const f of files) {
            decoded.push({ name: f.name, pcm: await decodeAudioFile(f) });
          }
          if (!cancelled) setJoinClips(decoded);
        } else {
          const audio = await decodeAudioFile(files[0]);
          if (!cancelled) {
            setPcm(audio);
            const dur = (audio.channels[0]?.length ?? 0) / Math.max(1, audio.sampleRate);
            setTrimStart(0);
            setTrimEnd(Number(dur.toFixed(2)));
          }
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not decode this audio file.');
      } finally {
        if (!cancelled) setDecoding(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [files, isJoiner]);

  const inspection = useMemo(() => (pcm ? inspectPcm(pcm) : null), [pcm]);
  const durationSec = inspection?.durationSec ?? 0;

  // Render spectrogram when needed
  useEffect(() => {
    if (mode !== 'audio-spectrogram' || !pcm || !specCanvasRef.current) return;
    const spec = computeSpectrogram(pcm, Number(fftSize), 320);
    const canvas = specCanvasRef.current;
    const width = Math.max(320, spec.columns);
    const height = 280;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, width, height);
    if (spec.columns === 0) return;

    const img = ctx.createImageData(width, height);
    for (let x = 0; x < width; x++) {
      const col = Math.min(spec.columns - 1, Math.floor((x / width) * spec.columns));
      const base = col * spec.bins;
      for (let y = 0; y < height; y++) {
        const freqRatio = 1 - y / (height - 1);
        const bin = Math.min(spec.bins - 1, Math.floor(freqRatio * (spec.bins - 1)));
        const db = spec.dbValues[base + bin];
        const norm = (db + 90) / 90;
        const [r, g, b] = paletteRgb(norm, specPalette);
        const p = (y * width + x) * 4;
        img.data[p] = r;
        img.data[p + 1] = g;
        img.data[p + 2] = b;
        img.data[p + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [mode, pcm, specPalette, fftSize]);

  // Render custom high-res waveform image
  useEffect(() => {
    if (mode !== 'audio-waveform' || !pcm || !waveCanvasRef.current) return;
    const canvas = waveCanvasRef.current;
    canvas.width = waveWidth;
    canvas.height = waveHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = waveBgColor;
    ctx.fillRect(0, 0, waveWidth, waveHeight);

    const bars = Math.min(260, Math.max(60, Math.floor(waveWidth / 5)));
    const peaks = computeWaveformPeaks(pcm, bars);
    const step = waveWidth / bars;
    const mid = waveHeight / 2;
    ctx.fillStyle = waveBarColor;
    peaks.forEach((p, idx) => {
      const top = mid - p.max * (mid - 14);
      const bottom = mid - p.min * (mid - 14);
      const h = Math.max(3, bottom - top);
      ctx.fillRect(idx * step + 1, top, Math.max(1.5, step - 2), h);
    });
  }, [mode, pcm, waveBarColor, waveBgColor, waveWidth, waveHeight]);

  const setWavOutput = (outPcm: PcmAudio, suffix: string, bits: 16 | 24 | 32 = 16) => {
    const wav = encodeWav(outPcm, bits);
    const base = files[0] ? fileBaseName(files[0].name) : 'audio';
    const item = createDownloadItem(wav, `${base}-${suffix}.wav`, 'audio/wav');
    setResults((prev) => {
      revokeDownloadItems(prev);
      return [item];
    });
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(new Blob([wav.slice()], { type: 'audio/wav' }));
    });
  };

  const runProcess = async () => {
    setError('');
    setProcessing(true);
    try {
      if (isJoiner) {
        if (joinClips.length < 2) throw new Error('Add at least 2 audio files to join.');
        const joined = joinPcm(
          joinClips.map((c) => c.pcm),
          gapSec,
          crossfadeSec,
        );
        setWavOutput(joined, 'joined');
        return;
      }

      if (!pcm) throw new Error('Drop an audio file first.');

      if (mode === 'audio-converter') {
        let converted = pcm;
        if (targetRate !== 'keep') {
          converted = resamplePcm(pcm, Number(targetRate));
        }
        if (outputContainer === 'webm') {
          const supported =
            typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
              ? 'audio/webm;codecs=opus'
              : 'audio/webm';
          const recorded = await transcodePcmToRecordedFormat(converted, supported);
          const base = files[0] ? fileBaseName(files[0].name) : 'audio';
          const item = createDownloadItem(recorded.blob, `${base}.webm`, recorded.mimeType);
          setResults((prev) => {
            revokeDownloadItems(prev);
            return [item];
          });
          setPreviewUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return URL.createObjectURL(recorded.blob);
          });
        } else {
          setWavOutput(converted, `converted-${bitDepth}bit`, Number(bitDepth) as 16 | 24 | 32);
        }
        return;
      }

      if (mode === 'audio-fade') {
        setWavOutput(fadePcm(pcm, fadeInSec, fadeOutSec, fadeCurve), 'faded');
        return;
      }
      if (mode === 'audio-trimmer') {
        if (trimEnd <= trimStart) throw new Error('End time must be greater than start time.');
        setWavOutput(trimPcm(pcm, trimStart, trimEnd), 'trimmed');
        return;
      }
      if (mode === 'audio-volume') {
        setWavOutput(gainPcm(pcm, gainDb, softLimit), 'volume');
        return;
      }
      if (mode === 'normalize-audio') {
        const res = normalizePcm(pcm, normMode, normTargetDb);
        setWavOutput(res.audio, `normalized-${normMode}`);
        return;
      }
      if (mode === 'reverse-audio') {
        setWavOutput(reversePcm(pcm), 'reversed');
        return;
      }
      if (mode === 'stereo-to-mono') {
        setWavOutput(stereoToMonoPcm(pcm, monoMode), `mono-${monoMode}`);
        return;
      }
      if (mode === 'remove-silence') {
        const res = removeSilencePcm(pcm, silenceThreshDb, minSilenceMs, paddingMs);
        if ((res.audio.channels[0]?.length ?? 0) === 0) {
          throw new Error('All audio fell below the silence threshold. Lower the threshold in dBFS.');
        }
        setWavOutput(res.audio, 'no-silence');
        return;
      }
      if (mode === 'audio-speed') {
        setWavOutput(speedPcm(pcm, speedRate), `speed-${speedRate}x`);
        return;
      }
      if (mode === 'audio-tempo') {
        setWavOutput(tempoShiftPcm(pcm, tempoRate), `tempo-${tempoRate}x`);
        return;
      }
      if (mode === 'audio-pitch') {
        setWavOutput(pitchShiftPcm(pcm, semitones), `pitch-${semitones >= 0 ? 'plus' : ''}${semitones}st`);
        return;
      }
      if (mode === 'audio-spectrogram' && specCanvasRef.current) {
        const blob = await canvasToBlob(specCanvasRef.current, 'png', 1);
        const base = files[0] ? fileBaseName(files[0].name) : 'audio';
        const item = createDownloadItem(blob, `${base}-spectrogram.png`, 'image/png');
        setResults((prev) => {
          revokeDownloadItems(prev);
          return [item];
        });
        return;
      }
      if (mode === 'audio-waveform' && waveCanvasRef.current) {
        const pngBlob = await canvasToBlob(waveCanvasRef.current, 'png', 1);
        const base = files[0] ? fileBaseName(files[0].name) : 'audio';
        const bars = Math.min(260, Math.max(60, Math.floor(waveWidth / 5)));
        const peaks = computeWaveformPeaks(pcm, bars);
        const step = waveWidth / bars;
        const mid = waveHeight / 2;
        const rects = peaks
          .map((p, idx) => {
            const top = mid - p.max * (mid - 14);
            const bottom = mid - p.min * (mid - 14);
            const h = Math.max(3, bottom - top);
            return `<rect x="${(idx * step + 1).toFixed(1)}" y="${top.toFixed(1)}" width="${Math.max(1.5, step - 2).toFixed(1)}" height="${h.toFixed(1)}" rx="1" fill="${waveBarColor}" />`;
          })
          .join('');
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${waveWidth}" height="${waveHeight}" viewBox="0 0 ${waveWidth} ${waveHeight}"><rect width="100%" height="100%" fill="${waveBgColor}"/>${rects}</svg>`;
        const items = [
          createDownloadItem(pngBlob, `${base}-waveform.png`, 'image/png'),
          createDownloadItem(svg, `${base}-waveform.svg`, 'image/svg+xml'),
        ];
        setResults((prev) => {
          revokeDownloadItems(prev);
          return items;
        });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Audio processing failed.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-4">
      <FileDropzone
        files={files}
        onFilesChange={setFiles}
        accept="audio/*,.mp3,.wav,.ogg,.flac,.m4a,.aac,.webm"
        multiple={isJoiner}
        label={isJoiner ? 'Drop 2 or more audio files in sequence' : 'Drop an audio file (MP3, WAV, OGG, FLAC, M4A, WebM)'}
        hint="Decoded 100% locally via Web Audio API — audio never leaves your device."
      />

      {decoding && <Callout tone="info">Decoding audio samples locally…</Callout>}
      {error && <ErrorCallout message={error} />}

      {isJoiner && joinClips.length > 0 && (
        <Panel title={`Clip sequence (${joinClips.length})`}>
          <div className="space-y-1.5 text-xs">
            {joinClips.map((c, idx) => {
              const dur = (c.pcm.channels[0]?.length ?? 0) / Math.max(1, c.pcm.sampleRate);
              return (
                <div key={`${c.name}-${idx}`} className="flex items-center justify-between rounded-lg bg-[var(--bg-canvas)] px-3 py-2">
                  <span className="truncate font-medium text-[var(--text-primary)]">
                    {idx + 1}. {c.name}
                  </span>
                  <span className="font-mono text-[var(--text-muted)]">
                    {formatTimeSec(dur)} · {c.pcm.channels.length}ch · {c.pcm.sampleRate} Hz
                  </span>
                </div>
              );
            })}
          </div>
          <Grid2>
            <Slider label="Gap between clips (sec)" value={gapSec} min={0} max={5} step={0.1} onChange={setGapSec} />
            <Slider label="Crossfade overlap (sec)" value={crossfadeSec} min={0} max={2} step={0.05} onChange={setCrossfadeSec} />
          </Grid2>
          <PrimaryButton onClick={runProcess} disabled={processing || joinClips.length < 2}>
            {processing ? 'Joining…' : 'Join clips & export WAV'}
          </PrimaryButton>
        </Panel>
      )}

      {!isJoiner && pcm && inspection && (
        <>
          {mode !== 'audio-spectrogram' && mode !== 'audio-waveform' && (
            <WaveformPreviewCanvas
              pcm={pcm}
              startSec={mode === 'audio-trimmer' ? trimStart : undefined}
              endSec={mode === 'audio-trimmer' ? trimEnd : undefined}
            />
          )}

          {mode === 'audio-inspector' && (
            <Panel title="Audio stream diagnostics">
              <StatGrid
                items={[
                  { label: 'Duration', value: formatTimeSec(inspection.durationSec) },
                  { label: 'Sample rate', value: `${inspection.sampleRate} Hz` },
                  { label: 'Channels', value: inspection.channelCount === 1 ? '1 (Mono)' : inspection.channelCount === 2 ? '2 (Stereo)' : String(inspection.channelCount) },
                  { label: 'Peak level', value: `${inspection.peakDbfs.toFixed(2)} dBFS` },
                  { label: 'RMS level', value: `${inspection.rmsDbfs.toFixed(2)} dBFS` },
                  { label: 'Crest factor', value: `${inspection.crestFactorDb.toFixed(2)} dB` },
                  { label: 'Clipped samples', value: inspection.clippedSamples.toLocaleString() },
                  { label: 'DC offset', value: inspection.dcOffset.toFixed(5) },
                  { label: '16-bit WAV size', value: formatBytes(inspection.estimatedWavBytes) },
                ]}
              />
            </Panel>
          )}

          {mode === 'audio-converter' && (
            <Panel title="Conversion settings">
              <Grid2>
                <Segmented
                  value={outputContainer}
                  onChange={setOutputContainer}
                  options={[
                    { id: 'wav', label: 'Lossless WAV (PCM)' },
                    { id: 'webm', label: 'WebM / Opus' },
                  ]}
                />
                <SelectField
                  label="Sample rate"
                  value={targetRate}
                  onChange={setTargetRate}
                  options={[
                    { id: 'keep', label: `Keep original (${pcm.sampleRate} Hz)` },
                    { id: '48000', label: '48,000 Hz' },
                    { id: '44100', label: '44,100 Hz' },
                    { id: '22050', label: '22,050 Hz' },
                    { id: '16000', label: '16,000 Hz' },
                  ]}
                />
              </Grid2>
              {outputContainer === 'wav' && (
                <Segmented
                  value={bitDepth}
                  onChange={setBitDepth}
                  options={[
                    { id: '16', label: '16-bit PCM' },
                    { id: '24', label: '24-bit PCM' },
                    { id: '32', label: '32-bit float' },
                  ]}
                />
              )}
              <PrimaryButton onClick={runProcess} disabled={processing}>
                {processing ? 'Converting…' : `Convert to ${outputContainer.toUpperCase()}`}
              </PrimaryButton>
            </Panel>
          )}

          {mode === 'audio-fade' && (
            <Panel title="Fade envelope">
              <Grid2>
                <Slider label="Fade in (sec)" value={fadeInSec} min={0} max={Math.max(1, durationSec / 2)} step={0.1} onChange={setFadeInSec} />
                <Slider label="Fade out (sec)" value={fadeOutSec} min={0} max={Math.max(1, durationSec / 2)} step={0.1} onChange={setFadeOutSec} />
              </Grid2>
              <Segmented
                value={fadeCurve}
                onChange={setFadeCurve}
                options={[
                  { id: 'sine', label: 'Sine S-curve' },
                  { id: 'linear', label: 'Linear' },
                  { id: 'exponential', label: 'Exponential' },
                ]}
              />
              <PrimaryButton onClick={runProcess} disabled={processing}>
                Apply fade & export WAV
              </PrimaryButton>
            </Panel>
          )}

          {mode === 'audio-trimmer' && (
            <Panel title="Trim window">
              <Grid2>
                <NumberField label="Start (sec)" value={trimStart} min={0} max={Math.max(0, trimEnd - 0.05)} step={0.05} onChange={setTrimStart} />
                <NumberField label="End (sec)" value={trimEnd} min={Math.min(durationSec, trimStart + 0.05)} max={Number(durationSec.toFixed(2))} step={0.05} onChange={setTrimEnd} />
              </Grid2>
              <PrimaryButton onClick={runProcess} disabled={processing}>
                Trim & export WAV
              </PrimaryButton>
            </Panel>
          )}

          {mode === 'audio-volume' && (
            <Panel title="Volume & limiting">
              <Slider label="Gain (dB)" value={gainDb} min={-24} max={24} step={0.5} onChange={setGainDb} />
              <Toggle label="Apply soft limiter (tanh) to prevent harsh digital clipping" checked={softLimit} onChange={setSoftLimit} />
              <PrimaryButton onClick={runProcess} disabled={processing}>
                Adjust volume & export WAV
              </PrimaryButton>
            </Panel>
          )}

          {mode === 'normalize-audio' && (
            <Panel title="Normalization">
              <Segmented
                value={normMode}
                onChange={setNormMode}
                options={[
                  { id: 'peak', label: 'Peak normalization' },
                  { id: 'rms', label: 'RMS loudness target' },
                ]}
              />
              <Slider label="Target level (dBFS)" value={normTargetDb} min={-24} max={-0.1} step={0.5} onChange={setNormTargetDb} />
              <PrimaryButton onClick={runProcess} disabled={processing}>
                Normalize & export WAV
              </PrimaryButton>
            </Panel>
          )}

          {mode === 'remove-silence' && (
            <Panel title="Silence gate">
              <Grid2>
                <Slider label="Threshold (dBFS)" value={silenceThreshDb} min={-70} max={-10} step={1} onChange={setSilenceThreshDb} />
                <Slider label="Min silence (ms)" value={minSilenceMs} min={50} max={2000} step={50} onChange={setMinSilenceMs} />
              </Grid2>
              <Slider label="Padding around speech (ms)" value={paddingMs} min={0} max={250} step={10} onChange={setPaddingMs} />
              <PrimaryButton onClick={runProcess} disabled={processing}>
                Remove silence & export WAV
              </PrimaryButton>
            </Panel>
          )}

          {mode === 'reverse-audio' && (
            <Panel title="Reverse playback">
              <p className="text-xs text-[var(--text-muted)]">
                Reverses sample order across all {pcm.channels.length} channel(s) while keeping {pcm.sampleRate} Hz fidelity.
              </p>
              <PrimaryButton onClick={runProcess} disabled={processing}>
                Reverse audio & export WAV
              </PrimaryButton>
            </Panel>
          )}

          {mode === 'stereo-to-mono' && (
            <Panel title="Channel fold-down">
              <Segmented
                value={monoMode}
                onChange={setMonoMode}
                options={[
                  { id: 'average', label: 'Average (L+R)/2' },
                  { id: 'left', label: 'Left only' },
                  { id: 'right', label: 'Right only' },
                  { id: 'side', label: 'Side (L-R)/2' },
                ]}
              />
              <PrimaryButton onClick={runProcess} disabled={processing}>
                Mix to mono & export WAV
              </PrimaryButton>
            </Panel>
          )}

          {mode === 'audio-speed' && (
            <Panel title="Playback speed (changes speed & pitch)">
              <Slider label="Speed multiplier" value={speedRate} min={0.25} max={3} step={0.05} onChange={setSpeedRate} />
              <PrimaryButton onClick={runProcess} disabled={processing}>
                Render {speedRate}× WAV
              </PrimaryButton>
            </Panel>
          )}

          {mode === 'audio-tempo' && (
            <Panel title="Time-stretch tempo (preserves pitch via WSOLA)">
              <Slider label="Tempo multiplier" value={tempoRate} min={0.5} max={2.0} step={0.05} onChange={setTempoRate} />
              <PrimaryButton onClick={runProcess} disabled={processing}>
                Render {tempoRate}× tempo WAV
              </PrimaryButton>
            </Panel>
          )}

          {mode === 'audio-pitch' && (
            <Panel title="Pitch shift (preserves duration via WSOLA)">
              <Slider label="Semitones" value={semitones} min={-12} max={12} step={1} onChange={setSemitones} />
              <PrimaryButton onClick={runProcess} disabled={processing}>
                Shift by {semitones > 0 ? `+${semitones}` : semitones} semitones & export WAV
              </PrimaryButton>
            </Panel>
          )}

          {mode === 'audio-spectrogram' && (
            <Panel title="STFT frequency spectrogram">
              <Grid2>
                <Segmented
                  value={specPalette}
                  onChange={setSpecPalette}
                  options={[
                    { id: 'magma', label: 'Magma' },
                    { id: 'viridis', label: 'Viridis' },
                    { id: 'cyan', label: 'Cyan' },
                  ]}
                />
                <Segmented
                  value={fftSize}
                  onChange={setFftSize}
                  options={[
                    { id: '512', label: '512 FFT' },
                    { id: '1024', label: '1024 FFT' },
                    { id: '2048', label: '2048 FFT' },
                  ]}
                />
              </Grid2>
              <canvas ref={specCanvasRef} className="w-full rounded-lg border border-[var(--border-subtle)]" />
              <p className="text-xs text-[var(--text-muted)]">
                Frequency range: 0 – {Math.round(pcm.sampleRate / 2).toLocaleString()} Hz over {formatTimeSec(durationSec)}.
              </p>
              <PrimaryButton onClick={runProcess} disabled={processing}>
                Export spectrogram PNG
              </PrimaryButton>
            </Panel>
          )}

          {mode === 'audio-waveform' && (
            <Panel title="Waveform graphic generator">
              <Grid2>
                <NumberField label="Width (px)" value={waveWidth} min={400} max={2400} step={50} onChange={setWaveWidth} />
                <NumberField label="Height (px)" value={waveHeight} min={120} max={800} step={20} onChange={setWaveHeight} />
              </Grid2>
              <Grid2>
                <label className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
                  <span>Wave color</span>
                  <input type="color" value={waveBarColor} onChange={(e) => setWaveBarColor(e.target.value)} />
                </label>
                <label className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
                  <span>Background</span>
                  <input type="color" value={waveBgColor} onChange={(e) => setWaveBgColor(e.target.value)} />
                </label>
              </Grid2>
              <canvas ref={waveCanvasRef} className="w-full rounded-lg border border-[var(--border-subtle)]" />
              <PrimaryButton onClick={runProcess} disabled={processing}>
                Export waveform PNG + SVG
              </PrimaryButton>
            </Panel>
          )}
        </>
      )}

      {previewUrl && (
        <Panel title="Processed preview">
          <audio controls src={previewUrl} className="w-full" />
        </Panel>
      )}

      {results.length > 0 && <ResultBar items={results} onClear={() => setResults([])} />}
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import { ResultBar } from '../../components/ResultBar';
import {
  Callout,
  ErrorCallout,
  Grid2,
  NumberField,
  Panel,
  PrimaryButton,
  Segmented,
  Slider,
  StatGrid,
  TextField,
  Toggle,
} from '../../components/ui/Controls';
import {
  DTMF_MATRIX,
  decodeAudioFile,
  encodeWav,
  generateBinauralPcm,
  generateDtmfPcm,
  generateMetronomeTrackPcm,
  generateNoisePcm,
  generateSweepPcm,
  generateTonePcm,
  type NoiseColor,
  type WaveformShape,
} from '../../engines/audio';
import { canvasToBlob } from '../../engines/image';
import { createDownloadItem, revokeDownloadItems, type DownloadItem } from '../../utils/download';

export type AudioGenRecMode =
  | 'binaural-beats'
  | 'dtmf-generator'
  | 'frequency-sweep'
  | 'metronome'
  | 'noise-generator'
  | 'tone-generator'
  | 'voice-recorder'
  | 'webcam-recorder'
  | 'screen-recorder';

const DTMF_KEYS = ['1', '2', '3', 'A', '4', '5', '6', 'B', '7', '8', '9', 'C', '*', '0', '#', 'D'];

const NOTE_PRESETS = [
  { label: 'C4 (261.6 Hz)', freq: 261.63 },
  { label: 'A4 (440 Hz)', freq: 440 },
  { label: 'C5 (523.3 Hz)', freq: 523.25 },
  { label: '1 kHz', freq: 1000 },
];

const BINAURAL_PRESETS = [
  { label: 'Delta (2 Hz)', beat: 2 },
  { label: 'Theta (6 Hz)', beat: 6 },
  { label: 'Alpha (10 Hz)', beat: 10 },
  { label: 'Beta (18 Hz)', beat: 18 },
  { label: 'Gamma (40 Hz)', beat: 40 },
];

export const AudioGeneratorsRecordersSuite: React.FC<{ mode: AudioGenRecMode }> = ({ mode }) => {
  const isRecorder = mode === 'voice-recorder' || mode === 'webcam-recorder' || mode === 'screen-recorder';
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<DownloadItem[]>([]);

  // Generator controls
  const [toneFreq, setToneFreq] = useState(440);
  const [toneShape, setToneShape] = useState<WaveformShape>('sine');
  const [toneGain, setToneGain] = useState(0.4);
  const [exportSec, setExportSec] = useState(5);

  const [carrierHz, setCarrierHz] = useState(200);
  const [beatHz, setBeatHz] = useState(10);

  const [sweepStart, setSweepStart] = useState(100);
  const [sweepEnd, setSweepEnd] = useState(4000);
  const [sweepDur, setSweepDur] = useState(4);
  const [sweepCurve, setSweepCurve] = useState<'linear' | 'logarithmic'>('logarithmic');

  const [noiseColor, setNoiseColor] = useState<NoiseColor>('pink');
  const [noiseGain, setNoiseGain] = useState(0.35);

  const [dtmfSeq, setDtmfSeq] = useState('1234567890#*');
  const [dtmfToneMs, setDtmfToneMs] = useState(180);
  const [dtmfGapMs, setDtmfGapMs] = useState(70);

  const [bpm, setBpm] = useState(120);
  const [beatsPerBar, setBeatsPerBar] = useState(4);
  const [currentBeat, setCurrentBeat] = useState(0);
  const [metronomeBars, setMetronomeBars] = useState(8);
  const tapTimesRef = useRef<number[]>([]);

  // AudioContext playback refs
  const audioCtxRef = useRef<AudioContext | null>(null);
  const stopPlaybackRef = useRef<(() => void) | null>(null);
  const liveOscRef = useRef<OscillatorNode | null>(null);
  const liveGainRef = useRef<GainNode | null>(null);

  // Recorder state
  const [recState, setRecState] = useState<'idle' | 'recording' | 'paused'>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [recordedUrl, setRecordedUrl] = useState('');
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [mirrorCam, setMirrorCam] = useState(true);
  const [captureMicInScreen, setCaptureMicInScreen] = useState(false);

  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const videoLiveRef = useRef<HTMLVideoElement>(null);
  const meterCanvasRef = useRef<HTMLCanvasElement>(null);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => () => revokeDownloadItems(results), [results]);

  const stopAudioEngine = () => {
    if (stopPlaybackRef.current) {
      stopPlaybackRef.current();
      stopPlaybackRef.current = null;
    }
    liveOscRef.current = null;
    liveGainRef.current = null;
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    setPlaying(false);
    setCurrentBeat(0);
  };

  const stopMediaCapture = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore if already stopped
      }
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    if (videoLiveRef.current) {
      videoLiveRef.current.srcObject = null;
    }
    setRecState('idle');
  };

  useEffect(() => {
    stopAudioEngine();
    stopMediaCapture();
    setError('');
    setResults((prev) => {
      revokeDownloadItems(prev);
      return [];
    });
    setRecordedBlob(null);
    setRecordedUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return '';
    });
    return () => {
      stopAudioEngine();
      stopMediaCapture();
    };
  }, [mode]);

  useEffect(() => {
    return () => {
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
  }, [recordedUrl]);

  // Live update for tone generator while playing
  useEffect(() => {
    if (mode === 'tone-generator' && playing && liveOscRef.current && liveGainRef.current && audioCtxRef.current) {
      const now = audioCtxRef.current.currentTime;
      liveOscRef.current.type = toneShape;
      liveOscRef.current.frequency.setTargetAtTime(toneFreq, now, 0.015);
      liveGainRef.current.gain.setTargetAtTime(toneGain, now, 0.015);
    }
  }, [mode, playing, toneFreq, toneShape, toneGain]);

  const makeCtx = () => {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) throw new Error('Web Audio API is unavailable in this browser.');
    return new Ctx();
  };

  const togglePlayGenerator = async () => {
    setError('');
    if (playing) {
      stopAudioEngine();
      return;
    }
    try {
      const ctx = makeCtx();
      audioCtxRef.current = ctx;
      if (ctx.state === 'suspended') await ctx.resume();

      if (mode === 'tone-generator') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = toneShape;
        osc.frequency.value = toneFreq;
        gain.gain.value = toneGain;
        osc.connect(gain).connect(ctx.destination);
        osc.start();
        liveOscRef.current = osc;
        liveGainRef.current = gain;
        stopPlaybackRef.current = () => {
          try {
            osc.stop();
          } catch {
            // ignore
          }
        };
        setPlaying(true);
        return;
      }

      if (mode === 'binaural-beats') {
        const leftOsc = ctx.createOscillator();
        const rightOsc = ctx.createOscillator();
        const merger = ctx.createChannelMerger(2);
        const gain = ctx.createGain();
        leftOsc.type = 'sine';
        rightOsc.type = 'sine';
        leftOsc.frequency.value = carrierHz;
        rightOsc.frequency.value = carrierHz + beatHz;
        gain.gain.value = toneGain;
        leftOsc.connect(merger, 0, 0);
        rightOsc.connect(merger, 0, 1);
        merger.connect(gain).connect(ctx.destination);
        leftOsc.start();
        rightOsc.start();
        stopPlaybackRef.current = () => {
          try {
            leftOsc.stop();
            rightOsc.stop();
          } catch {
            // ignore
          }
        };
        setPlaying(true);
        return;
      }

      if (mode === 'noise-generator') {
        const pcm = generateNoisePcm(noiseColor, 3, noiseGain, ctx.sampleRate);
        const buf = ctx.createBuffer(1, pcm.channels[0].length, ctx.sampleRate);
        buf.copyToChannel(new Float32Array(pcm.channels[0]), 0);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        src.connect(ctx.destination);
        src.start();
        stopPlaybackRef.current = () => {
          try {
            src.stop();
          } catch {
            // ignore
          }
        };
        setPlaying(true);
        return;
      }

      if (mode === 'frequency-sweep' || mode === 'dtmf-generator') {
        const pcm =
          mode === 'frequency-sweep'
            ? generateSweepPcm(sweepStart, sweepEnd, sweepDur, sweepCurve, toneGain, ctx.sampleRate)
            : generateDtmfPcm(dtmfSeq, dtmfToneMs, dtmfGapMs, toneGain, ctx.sampleRate);
        if ((pcm.channels[0]?.length ?? 0) === 0) throw new Error('Enter valid DTMF digits (0-9, A-D, *, #).');
        const buf = ctx.createBuffer(1, pcm.channels[0].length, ctx.sampleRate);
        buf.copyToChannel(new Float32Array(pcm.channels[0]), 0);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        src.onended = () => stopAudioEngine();
        src.start();
        stopPlaybackRef.current = () => {
          try {
            src.stop();
          } catch {
            // ignore
          }
        };
        setPlaying(true);
        return;
      }

      if (mode === 'metronome') {
        let nextTime = ctx.currentTime + 0.05;
        let beatIndex = 0;
        const lookahead = () => {
          while (nextTime < ctx.currentTime + 0.12) {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            const accented = beatIndex % beatsPerBar === 0;
            osc.frequency.value = accented ? 1200 : 800;
            g.gain.setValueAtTime(accented ? 0.65 : 0.35, nextTime);
            g.gain.exponentialRampToValueAtTime(0.001, nextTime + 0.055);
            osc.connect(g).connect(ctx.destination);
            osc.start(nextTime);
            osc.stop(nextTime + 0.06);
            const uiBeat = (beatIndex % beatsPerBar) + 1;
            const delay = Math.max(0, (nextTime - ctx.currentTime) * 1000);
            window.setTimeout(() => setCurrentBeat(uiBeat), delay);
            beatIndex++;
            nextTime += 60 / Math.max(30, Math.min(300, bpm));
          }
        };
        lookahead();
        const timer = window.setInterval(lookahead, 25);
        stopPlaybackRef.current = () => {
          window.clearInterval(timer);
        };
        setPlaying(true);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Playback failed.');
      stopAudioEngine();
    }
  };

  const playSingleDtmfDigit = (digit: string) => {
    setDtmfSeq((prev) => `${prev}${digit}`);
    const pair = DTMF_MATRIX[digit];
    if (!pair) return;
    try {
      const ctx = makeCtx();
      const [f1, f2] = pair;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.25, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      o1.frequency.value = f1;
      o2.frequency.value = f2;
      o1.connect(g);
      o2.connect(g);
      g.connect(ctx.destination);
      o1.start();
      o2.start();
      o1.stop(ctx.currentTime + 0.19);
      o2.stop(ctx.currentTime + 0.19);
      window.setTimeout(() => void ctx.close().catch(() => undefined), 260);
    } catch {
      // ignore click preview failure
    }
  };

  const handleTapTempo = () => {
    const now = performance.now();
    const recent = tapTimesRef.current.filter((t) => now - t < 3000);
    recent.push(now);
    tapTimesRef.current = recent.slice(-6);
    if (recent.length >= 2) {
      const gaps: number[] = [];
      for (let i = 1; i < recent.length; i++) gaps.push(recent[i] - recent[i - 1]);
      const avgGapMs = gaps.reduce((a, b) => a + b, 0) / gaps.length;
      setBpm(Math.max(30, Math.min(300, Math.round(60000 / avgGapMs))));
    }
  };

  const exportGeneratorWav = () => {
    setError('');
    try {
      let pcm;
      let filename = `${mode}.wav`;
      if (mode === 'tone-generator') {
        pcm = generateTonePcm(toneFreq, exportSec, toneShape, toneGain);
        filename = `tone-${toneFreq}hz-${toneShape}.wav`;
      } else if (mode === 'binaural-beats') {
        pcm = generateBinauralPcm(carrierHz, beatHz, exportSec, toneGain);
        filename = `binaural-${carrierHz}hz-${beatHz}hz.wav`;
      } else if (mode === 'frequency-sweep') {
        pcm = generateSweepPcm(sweepStart, sweepEnd, sweepDur, sweepCurve, toneGain);
        filename = `sweep-${sweepStart}-${sweepEnd}hz.wav`;
      } else if (mode === 'noise-generator') {
        pcm = generateNoisePcm(noiseColor, exportSec, noiseGain);
        filename = `${noiseColor}-noise-${exportSec}s.wav`;
      } else if (mode === 'dtmf-generator') {
        pcm = generateDtmfPcm(dtmfSeq, dtmfToneMs, dtmfGapMs, toneGain);
        if ((pcm.channels[0]?.length ?? 0) === 0) throw new Error('Enter DTMF digits (0-9, A-D, *, #) first.');
        filename = `dtmf-tones.wav`;
      } else {
        pcm = generateMetronomeTrackPcm(bpm, beatsPerBar, metronomeBars);
        filename = `metronome-${bpm}bpm-${beatsPerBar}beat.wav`;
      }
      const wav = encodeWav(pcm, 16);
      const item = createDownloadItem(wav, filename, 'audio/wav');
      setResults((prev) => {
        revokeDownloadItems(prev);
        return [item];
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'WAV export failed.');
    }
  };

  const startRecorder = async () => {
    setError('');
    setRecordedBlob(null);
    setRecordedUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return '';
    });
    setElapsedSec(0);

    try {
      if (!navigator.mediaDevices) throw new Error('MediaDevices API is unavailable (requires HTTPS or localhost).');
      let stream: MediaStream;
      if (mode === 'voice-recorder') {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } else if (mode === 'webcam-recorder') {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      } else {
        const display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
        if (captureMicInScreen) {
          try {
            const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
            stream = new MediaStream([...display.getTracks(), ...mic.getAudioTracks()]);
          } catch {
            stream = display;
          }
        } else {
          stream = display;
        }
      }

      mediaStreamRef.current = stream;
      if (videoLiveRef.current && mode !== 'voice-recorder') {
        videoLiveRef.current.srcObject = stream;
      }

      // Live meter for voice recorder
      if (mode === 'voice-recorder' && meterCanvasRef.current) {
        const ctx = makeCtx();
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        src.connect(analyser);
        const data = new Uint8Array(analyser.fftSize);
        const drawMeter = () => {
          const canvas = meterCanvasRef.current;
          if (!canvas) return;
          const c = canvas.getContext('2d');
          if (!c) return;
          analyser.getByteTimeDomainData(data);
          c.fillStyle = '#0f172a';
          c.fillRect(0, 0, canvas.width, canvas.height);
          c.strokeStyle = '#38bdf8';
          c.lineWidth = 2;
          c.beginPath();
          const slice = canvas.width / data.length;
          for (let i = 0; i < data.length; i++) {
            const y = ((data[i] - 128) / 128) * (canvas.height * 0.42) + canvas.height / 2;
            if (i === 0) c.moveTo(0, y);
            else c.lineTo(i * slice, y);
          }
          c.stroke();
          rafRef.current = requestAnimationFrame(drawMeter);
        };
        rafRef.current = requestAnimationFrame(drawMeter);
      }

      const chunks: Blob[] = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = () => {
        const mime = recorder.mimeType || (mode === 'voice-recorder' ? 'audio/webm' : 'video/webm');
        const blob = new Blob(chunks, { type: mime });
        setRecordedBlob(blob);
        setRecordedUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return URL.createObjectURL(blob);
        });
        const ext = mime.includes('mp4') ? 'mp4' : 'webm';
        const item = createDownloadItem(blob, `${mode}-${Date.now()}.${ext}`, mime);
        setResults((prev) => {
          revokeDownloadItems(prev);
          return [item];
        });
        stopMediaCapture();
      };

      stream.getTracks().forEach((t) => {
        t.onended = () => {
          if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
          }
        };
      });

      recorder.start(250);
      setRecState('recording');
      timerRef.current = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    } catch (e) {
      stopMediaCapture();
      setError(e instanceof Error ? e.message : 'Could not start capture. Check browser permissions.');
    }
  };

  const togglePauseRecorder = () => {
    const rec = mediaRecorderRef.current;
    if (!rec) return;
    if (rec.state === 'recording') {
      rec.pause();
      setRecState('paused');
    } else if (rec.state === 'paused') {
      rec.resume();
      setRecState('recording');
    }
  };

  const exportRecordedVoiceAsWav = async () => {
    if (!recordedBlob) return;
    try {
      const f = new File([recordedBlob], 'recording.webm', { type: recordedBlob.type });
      const pcm = await decodeAudioFile(f);
      const wav = encodeWav(pcm, 16);
      const item = createDownloadItem(wav, `voice-recording-${Date.now()}.wav`, 'audio/wav');
      setResults((prev) => [...prev, item]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not convert recording to WAV.');
    }
  };

  const captureWebcamSnapshot = async () => {
    const video = videoLiveRef.current;
    if (!video || video.videoWidth === 0) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (mirrorCam) {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0);
    const blob = await canvasToBlob(canvas, 'png', 1);
    const item = createDownloadItem(blob, `webcam-snapshot-${Date.now()}.png`, 'image/png');
    setResults((prev) => [...prev, item]);
  };

  return (
    <div className="space-y-4">
      {error && <ErrorCallout message={error} />}

      {!isRecorder && (
        <>
          {mode === 'tone-generator' && (
            <Panel title="Oscillator controls">
              <div className="flex flex-wrap gap-1.5">
                {NOTE_PRESETS.map((n) => (
                  <button
                    key={n.label}
                    type="button"
                    onClick={() => setToneFreq(n.freq)}
                    className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs hover:border-[var(--accent)]"
                  >
                    {n.label}
                  </button>
                ))}
              </div>
              <Segmented
                value={toneShape}
                onChange={setToneShape}
                options={[
                  { id: 'sine', label: 'Sine' },
                  { id: 'square', label: 'Square' },
                  { id: 'sawtooth', label: 'Sawtooth' },
                  { id: 'triangle', label: 'Triangle' },
                ]}
              />
              <Grid2>
                <Slider label="Frequency (Hz)" value={toneFreq} min={20} max={4000} step={1} onChange={setToneFreq} />
                <Slider label="Volume" value={toneGain} min={0.05} max={1} step={0.05} onChange={setToneGain} />
              </Grid2>
              <NumberField label="WAV export duration (sec)" value={exportSec} min={1} max={120} step={1} onChange={setExportSec} />
            </Panel>
          )}

          {mode === 'binaural-beats' && (
            <Panel title="Binaural beat frequencies (use stereo headphones)">
              <div className="flex flex-wrap gap-1.5">
                {BINAURAL_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setBeatHz(p.beat)}
                    className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs hover:border-[var(--accent)]"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <Grid2>
                <Slider label="Left ear carrier (Hz)" value={carrierHz} min={60} max={600} step={1} onChange={setCarrierHz} />
                <Slider label="Beat offset (Hz)" value={beatHz} min={1} max={50} step={0.5} onChange={setBeatHz} />
              </Grid2>
              <StatGrid
                items={[
                  { label: 'Left channel', value: `${carrierHz} Hz` },
                  { label: 'Right channel', value: `${carrierHz + beatHz} Hz` },
                  { label: 'Perceived beat', value: `${beatHz} Hz` },
                ]}
              />
              <Grid2>
                <Slider label="Volume" value={toneGain} min={0.05} max={0.9} step={0.05} onChange={setToneGain} />
                <NumberField label="WAV export duration (sec)" value={exportSec} min={1} max={180} step={1} onChange={setExportSec} />
              </Grid2>
            </Panel>
          )}

          {mode === 'frequency-sweep' && (
            <Panel title="Chirp sweep configuration">
              <Segmented
                value={sweepCurve}
                onChange={setSweepCurve}
                options={[
                  { id: 'logarithmic', label: 'Logarithmic (octave linear)' },
                  { id: 'linear', label: 'Linear Hz/s' },
                ]}
              />
              <Grid2>
                <NumberField label="Start frequency (Hz)" value={sweepStart} min={10} max={20000} step={10} onChange={setSweepStart} />
                <NumberField label="End frequency (Hz)" value={sweepEnd} min={10} max={22000} step={10} onChange={setSweepEnd} />
              </Grid2>
              <Grid2>
                <Slider label="Duration (sec)" value={sweepDur} min={0.5} max={20} step={0.5} onChange={setSweepDur} />
                <Slider label="Volume" value={toneGain} min={0.05} max={1} step={0.05} onChange={setToneGain} />
              </Grid2>
            </Panel>
          )}

          {mode === 'noise-generator' && (
            <Panel title="Colored noise synthesis">
              <Segmented
                value={noiseColor}
                onChange={setNoiseColor}
                options={[
                  { id: 'white', label: 'White (flat)' },
                  { id: 'pink', label: 'Pink (-3dB/oct)' },
                  { id: 'brown', label: 'Brown (-6dB/oct)' },
                  { id: 'blue', label: 'Blue (+3dB/oct)' },
                ]}
              />
              <Grid2>
                <Slider label="Volume" value={noiseGain} min={0.05} max={1} step={0.05} onChange={setNoiseGain} />
                <NumberField label="WAV export duration (sec)" value={exportSec} min={1} max={120} step={1} onChange={setExportSec} />
              </Grid2>
            </Panel>
          )}

          {mode === 'dtmf-generator' && (
            <Panel title="DTMF dial pad & sequence">
              <div className="grid max-w-xs grid-cols-4 gap-2">
                {DTMF_KEYS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => playSingleDtmfDigit(key)}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] py-2.5 font-mono text-sm font-semibold hover:border-[var(--accent)]"
                  >
                    {key}
                  </button>
                ))}
              </div>
              <TextField label="Dial sequence" value={dtmfSeq} onChange={setDtmfSeq} placeholder="e.g. 1234567890*#" />
              <Grid2>
                <Slider label="Tone length (ms)" value={dtmfToneMs} min={60} max={500} step={10} onChange={setDtmfToneMs} />
                <Slider label="Pause (ms)" value={dtmfGapMs} min={20} max={400} step={10} onChange={setDtmfGapMs} />
              </Grid2>
            </Panel>
          )}

          {mode === 'metronome' && (
            <Panel title="Precision Web Audio metronome">
              <div className="flex flex-wrap items-center gap-2">
                {Array.from({ length: beatsPerBar }, (_, idx) => {
                  const beatNum = idx + 1;
                  const active = playing && currentBeat === beatNum;
                  return (
                    <div
                      key={beatNum}
                      className={`flex h-11 w-11 items-center justify-center rounded-full border font-mono text-sm font-bold transition ${
                        active
                          ? beatNum === 1
                            ? 'border-amber-400 bg-amber-500 text-slate-950 scale-110'
                            : 'border-[var(--accent)] bg-[var(--accent)] text-white scale-105'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)]'
                      }`}
                    >
                      {beatNum}
                    </div>
                  );
                })}
                <button
                  type="button"
                  onClick={handleTapTempo}
                  className="ml-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-medium hover:border-[var(--accent)]"
                >
                  Tap tempo
                </button>
              </div>
              <Grid2>
                <Slider label={`Tempo (${bpm} BPM)`} value={bpm} min={30} max={300} step={1} onChange={setBpm} />
                <NumberField label="Beats per bar" value={beatsPerBar} min={1} max={12} step={1} onChange={setBeatsPerBar} />
              </Grid2>
              <NumberField label="WAV export bars" value={metronomeBars} min={1} max={64} step={1} onChange={setMetronomeBars} />
            </Panel>
          )}

          <div className="flex flex-wrap gap-2">
            <PrimaryButton onClick={togglePlayGenerator}>
              {playing ? 'Stop audio' : mode === 'frequency-sweep' || mode === 'dtmf-generator' ? 'Play sequence' : 'Start live audio'}
            </PrimaryButton>
            <button
              type="button"
              onClick={exportGeneratorWav}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
            >
              Export WAV
            </button>
          </div>
        </>
      )}

      {isRecorder && (
        <Panel title="Local media capture">
          {mode === 'voice-recorder' && (
            <canvas ref={meterCanvasRef} width={720} height={110} className="w-full rounded-lg border border-[var(--border-subtle)] bg-slate-950" />
          )}
          {mode !== 'voice-recorder' && (
            <>
              {mode === 'webcam-recorder' && (
                <Toggle label="Mirror webcam preview" checked={mirrorCam} onChange={setMirrorCam} />
              )}
              {mode === 'screen-recorder' && (
                <Toggle label="Also capture microphone audio if granted" checked={captureMicInScreen} onChange={setCaptureMicInScreen} />
              )}
              <video
                ref={videoLiveRef}
                autoPlay
                muted
                playsInline
                className={`max-h-80 w-full rounded-lg border border-[var(--border-subtle)] bg-black ${mode === 'webcam-recorder' && mirrorCam ? '-scale-x-100' : ''}`}
              />
            </>
          )}

          <StatGrid
            items={[
              { label: 'Status', value: recState === 'idle' ? 'Ready' : recState === 'recording' ? 'Recording' : 'Paused' },
              { label: 'Elapsed', value: `${Math.floor(elapsedSec / 60)}:${String(elapsedSec % 60).padStart(2, '0')}` },
            ]}
          />

          <div className="flex flex-wrap gap-2">
            {recState === 'idle' ? (
              <PrimaryButton onClick={startRecorder}>
                {mode === 'voice-recorder'
                  ? 'Start microphone recording'
                  : mode === 'webcam-recorder'
                    ? 'Start webcam recording'
                    : 'Share screen & record'}
              </PrimaryButton>
            ) : (
              <>
                <PrimaryButton onClick={() => mediaRecorderRef.current?.stop()}>Stop & save</PrimaryButton>
                <button
                  type="button"
                  onClick={togglePauseRecorder}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-2 text-sm font-medium"
                >
                  {recState === 'paused' ? 'Resume' : 'Pause'}
                </button>
                {mode === 'webcam-recorder' && (
                  <button
                    type="button"
                    onClick={captureWebcamSnapshot}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-2 text-sm font-medium"
                  >
                    Snapshot PNG
                  </button>
                )}
              </>
            )}
          </div>

          {recordedUrl && (
            <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
              {mode === 'voice-recorder' ? (
                <>
                  <audio controls src={recordedUrl} className="w-full" />
                  <button
                    type="button"
                    onClick={exportRecordedVoiceAsWav}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium hover:border-[var(--accent)]"
                  >
                    Convert recording to lossless WAV
                  </button>
                </>
              ) : (
                <video controls src={recordedUrl} className="max-h-80 w-full rounded-lg border border-[var(--border-subtle)] bg-black" />
              )}
            </div>
          )}

          <Callout tone="info">Everything is recorded in browser memory — zero uploads or external servers.</Callout>
        </Panel>
      )}

      {results.length > 0 && <ResultBar items={results} onClear={() => setResults([])} />}
    </div>
  );
};

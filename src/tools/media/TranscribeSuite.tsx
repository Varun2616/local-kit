import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import { ResultBar } from '../../components/ResultBar';
import {
  Callout,
  CodeBlock,
  ErrorCallout,
  Grid2,
  Panel,
  PrimaryButton,
  Segmented,
  SelectField,
  Toggle,
} from '../../components/ui/Controls';
import { fileBaseName } from '../../engines/image';
import {
  SPEECH_LANGUAGES,
  extractSpeechAudio,
  formatTimestamp,
  formatTranscript,
  startTranscription,
  type TranscriptFormat,
  type TranscriptSegment,
} from '../../engines/transcribe';
import { releaseFFmpeg } from '../../engines/video';
import { createDownloadItem, revokeDownloadItems, type DownloadItem } from '../../utils/download';

export type TranscribeMode =
  | 'video-transcriber'
  | 'webm-to-text'
  | 'mp4-to-text'
  | 'audio-to-text'
  | 'voice-to-text'
  | 'subtitle-generator';

const AUDIO_TYPES = 'audio/*,.mp3,.wav,.m4a,.aac,.ogg,.opus,.flac,.weba';
const VIDEO_TYPES = 'video/*,.mp4,.webm,.mov,.mkv,.avi,.m4v';

const INPUTS: Record<TranscribeMode, { accept: string; label: string }> = {
  'video-transcriber': { accept: `${VIDEO_TYPES},${AUDIO_TYPES}`, label: 'Drop a video or audio file' },
  'webm-to-text': { accept: 'video/webm,audio/webm,.webm,.weba', label: 'Drop a WebM file' },
  'mp4-to-text': { accept: 'video/mp4,audio/mp4,.mp4,.m4v,.m4a', label: 'Drop an MP4 file' },
  'audio-to-text': { accept: `${AUDIO_TYPES},.webm`, label: 'Drop an audio file (MP3, WAV, M4A, OGG, FLAC)' },
  'voice-to-text': { accept: `${AUDIO_TYPES},.webm`, label: 'Or drop a voice note you already have' },
  'subtitle-generator': { accept: `${VIDEO_TYPES},${AUDIO_TYPES}`, label: 'Drop the video that needs subtitles' },
};

const languageNames = new Intl.DisplayNames(['en'], { type: 'language' });
const languageName = (code: string) =>
  code === 'jw' ? 'Javanese' : (languageNames.of(code) ?? code);

const LANGUAGE_OPTIONS = [
  { id: 'auto', label: 'Detect automatically' },
  ...SPEECH_LANGUAGES.map((id) => ({ id, label: languageName(id) })).sort((a, b) =>
    a.label.localeCompare(b.label)
  ),
];

const DOWNLOADS: { format: TranscriptFormat; suffix: string; mime: string }[] = [
  { format: 'txt', suffix: '.txt', mime: 'text/plain' },
  { format: 'timed', suffix: '-timestamps.txt', mime: 'text/plain' },
  { format: 'srt', suffix: '.srt', mime: 'application/x-subrip' },
  { format: 'vtt', suffix: '.vtt', mime: 'text/vtt' },
];

type Phase = 'idle' | 'audio' | 'model' | 'listening';

export const TranscribeSuite: React.FC<{ mode: TranscribeMode }> = ({ mode }) => {
  const [files, setFiles] = useState<File[]>([]);
  const [language, setLanguage] = useState('auto');
  const [translate, setTranslate] = useState(false);
  const [format, setFormat] = useState<TranscriptFormat>(mode === 'subtitle-generator' ? 'srt' : 'txt');
  const [phase, setPhase] = useState<Phase>('idle');
  const [ratio, setRatio] = useState(0);
  const [detected, setDetected] = useState('');
  const [segments, setSegments] = useState<TranscriptSegment[]>([]);
  const [results, setResults] = useState<DownloadItem[]>([]);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [recording, setRecording] = useState(false);

  // Each run gets a number, so late answers from a cancelled run are ignored.
  const runId = useRef(0);
  const stopWorker = useRef<(() => void) | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const extracting = useRef(false);

  const running = phase !== 'idle';
  const file = files[0];

  const stopEverything = () => {
    runId.current++;
    stopWorker.current?.();
    stopWorker.current = null;
    if (extracting.current) releaseFFmpeg();
    extracting.current = false;
  };

  useEffect(
    () => () => {
      stopEverything();
      const active = recorder.current;
      if (active) {
        active.onstop = null;
        active.stream.getTracks().forEach((track) => track.stop());
      }
    },
    []
  );
  useEffect(() => () => revokeDownloadItems(results), [results]);

  const publish = (done: TranscriptSegment[], name: string) =>
    setResults(
      DOWNLOADS.map((d) => createDownloadItem(formatTranscript(done, d.format), `${name}${d.suffix}`, d.mime))
    );

  const clearOutput = () => {
    setError('');
    setNotice('');
    setDetected('');
    setSegments([]);
    setResults([]);
  };

  const changeFiles = (next: File[]) => {
    stopEverything();
    setPhase('idle');
    clearOutput();
    setFiles(next);
  };

  const transcribe = async (source: File) => {
    stopEverything();
    const id = runId.current;
    const current = () => runId.current === id;
    const name = fileBaseName(source.name);
    let latest: TranscriptSegment[] = [];
    clearOutput();
    setRatio(0);
    setPhase('audio');
    try {
      extracting.current = true;
      const pcm = await extractSpeechAudio(source, (r) => {
        if (current()) setRatio(Math.max(0, Math.min(1, r)));
      });
      if (!current()) return;
      extracting.current = false;
      setRatio(0);
      setPhase('model');
      const stop = await startTranscription(
        { pcm, language: language === 'auto' ? null : language, translate },
        (event) => {
          if (!current()) return;
          if (event.type === 'loading') {
            setRatio(event.ratio);
            if (event.ratio >= 1) {
              setRatio(0);
              setPhase('listening');
            }
          } else if (event.type === 'language') {
            setDetected(event.language);
          } else if (event.type === 'progress') {
            latest = event.segments;
            setPhase('listening');
            setRatio(event.ratio);
            setSegments(latest);
          } else {
            stopWorker.current = null;
            setPhase('idle');
            if (event.type === 'error') setError(event.message);
            else if (latest.length === 0) setNotice('No speech was found in this file.');
            if (latest.length > 0) publish(latest, name);
          }
        }
      );
      if (current()) stopWorker.current = stop;
      else stop();
    } catch (e) {
      if (!current()) return;
      extracting.current = false;
      setPhase('idle');
      setError(e instanceof Error ? e.message : 'Transcription failed.');
    }
  };

  const cancel = () => {
    stopEverything();
    setPhase('idle');
    if (segments.length > 0 && file) {
      publish(segments, fileBaseName(file.name));
      setNotice('Stopped early. The text so far is below.');
    }
  };

  const startRecording = async () => {
    changeFiles([]);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser does not allow microphone recording here.');
      const id = runId.current;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (runId.current !== id) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const chunks: Blob[] = [];
      const next = new MediaRecorder(stream);
      next.ondataavailable = (e) => chunks.push(e.data);
      next.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        recorder.current = null;
        setRecording(false);
        const ext = next.mimeType.includes('mp4') ? 'mp4' : 'webm';
        const recorded = new File(chunks, `voice-note.${ext}`, { type: next.mimeType });
        setFiles([recorded]);
        void transcribe(recorded);
      };
      recorder.current = next;
      next.start();
      setRecording(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start the microphone.');
    }
  };

  const status = {
    idle: '',
    audio: 'Reading the audio…',
    model: 'Loading the speech model (about 95 MB the first time, then stored for offline use)…',
    listening: 'Writing down the speech…',
  }[phase];
  const percent = Math.round(ratio * 100);

  return (
    <div className="space-y-4">
      {mode === 'voice-to-text' && (
        <Panel title="Record your voice" description="Speak, then stop. The text appears by itself.">
          <PrimaryButton
            onClick={() => (recording ? recorder.current?.stop() : void startRecording())}
            disabled={running}
            icon={recording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
          >
            {recording ? 'Stop and transcribe' : 'Start recording'}
          </PrimaryButton>
        </Panel>
      )}

      {!recording && (
        <FileDropzone
          files={files}
          onFilesChange={changeFiles}
          accept={INPUTS[mode].accept}
          label={INPUTS[mode].label}
          hint="Transcribed on this device. Your file is never uploaded."
        />
      )}

      <Panel title="Speech settings">
        <div className="space-y-4">
          <Grid2>
            <SelectField
              label="Language spoken"
              value={language}
              onChange={setLanguage}
              options={LANGUAGE_OPTIONS}
              hint="Choosing the language gives better results than detecting it."
            />
            <Toggle
              label="Translate to English"
              checked={translate}
              onChange={setTranslate}
              hint="Writes English text whatever language is spoken."
            />
          </Grid2>
          <div className="flex flex-wrap gap-2">
            <PrimaryButton
              onClick={() => file && void transcribe(file)}
              disabled={!file || running || recording}
              busy={running}
              busyLabel="Working…"
            >
              {mode === 'subtitle-generator' ? 'Make subtitles' : 'Transcribe'}
            </PrimaryButton>
            {running && (
              <button
                type="button"
                onClick={cancel}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-2 text-xs font-medium hover:border-[var(--accent)]"
              >
                Stop
              </button>
            )}
          </div>
          {running && (
            <div className="space-y-1.5">
              <div className="flex justify-between gap-3 text-xs text-[var(--text-secondary)]">
                <span role="status">{status}</span>
                <span className="tabular-nums">{percent}%</span>
              </div>
              <div
                role="progressbar"
                aria-label="Transcription progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
                className="h-1.5 overflow-hidden rounded-full bg-[var(--bg-canvas)]"
              >
                <div className="h-full bg-[var(--accent)] transition-all" style={{ width: `${Math.max(3, percent)}%` }} />
              </div>
            </div>
          )}
        </div>
      </Panel>

      <ErrorCallout message={error} />
      {notice && <Callout>{notice}</Callout>}

      {segments.length > 0 && (
        <Panel
          title={mode === 'subtitle-generator' ? 'Subtitles' : 'Transcript'}
          description={[
            detected && `Detected language: ${languageName(detected)}`,
            `Speech up to ${formatTimestamp(segments[segments.length - 1].end).slice(0, 8)}`,
            'Written by a speech model, so check names and numbers.',
          ]
            .filter(Boolean)
            .join(' · ')}
        >
          <div className="space-y-3">
            <Segmented
              ariaLabel="Transcript format"
              value={format}
              onChange={setFormat}
              options={[
                { id: 'txt', label: 'Plain text' },
                { id: 'timed', label: 'With times' },
                { id: 'srt', label: 'SRT subtitles' },
                { id: 'vtt', label: 'VTT subtitles' },
              ]}
            />
            <div className="[&_pre]:whitespace-pre-wrap [&_pre]:break-words">
              <CodeBlock code={formatTranscript(segments, format)} label={format === 'timed' ? 'txt' : format} maxHeight={420} />
            </div>
          </div>
        </Panel>
      )}

      {results.length > 0 && <ResultBar items={results} zipName={`${file ? fileBaseName(file.name) : 'transcript'}-transcript.zip`} />}
    </div>
  );
};

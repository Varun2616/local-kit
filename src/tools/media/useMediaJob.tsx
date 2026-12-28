import React, { useEffect, useRef, useState } from 'react';
import { PrimaryButton } from '../../components/ui/Controls';
import { releaseFFmpeg } from '../../engines/video';
import { revokeDownloadItems, type DownloadItem } from '../../utils/download';

export interface MediaJob {
  running: boolean;
  ratio: number;
  status: string;
  error: string;
  results: DownloadItem[];
  run: (work: (step: MediaJobStep) => Promise<void>) => Promise<void>;
  stop: () => void;
  /** Stops any run and clears its results; call it when the input files change. */
  reset: () => void;
}

export interface MediaJobStep {
  active: () => boolean;
  status: (text: string) => void;
  progress: (ratio: number) => void;
  add: (item: DownloadItem) => void;
  fail: (message: string) => void;
}

/** One FFmpeg job at a time, with progress, results, and a Stop that really ends the work. */
export function useMediaJob(): MediaJob {
  const [running, setRunning] = useState(false);
  const [ratio, setRatio] = useState(0);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [results, setResults] = useState<DownloadItem[]>([]);
  // Each run gets a number, so late answers from a stopped run are ignored.
  const runId = useRef(0);
  const busy = useRef(false);
  const made = useRef<DownloadItem[]>([]);

  const stop = () => {
    runId.current++;
    if (busy.current) releaseFFmpeg();
    busy.current = false;
    setRunning(false);
  };

  const clear = () => {
    revokeDownloadItems(made.current);
    made.current = [];
    setResults([]);
    setError('');
    setRatio(0);
  };

  useEffect(
    () => () => {
      runId.current++;
      if (busy.current) releaseFFmpeg();
      revokeDownloadItems(made.current);
    },
    []
  );

  const run: MediaJob['run'] = async (work) => {
    stop();
    clear();
    const id = runId.current;
    const active = () => runId.current === id;
    busy.current = true;
    setStatus('Starting the converter…');
    setRunning(true);
    try {
      await work({
        active,
        status: (text) => active() && setStatus(text),
        progress: (value) => active() && setRatio(value),
        add: (item) => {
          if (!active()) return revokeDownloadItems([item]);
          made.current = [...made.current, item];
          setResults(made.current);
        },
        fail: (message) => active() && setError(message),
      });
    } catch (e) {
      if (!active()) return;
      // A crash can leave FFmpeg unusable, so the next run starts a fresh one.
      releaseFFmpeg();
      setError(e instanceof Error ? e.message : 'The conversion failed.');
    }
    if (!active()) return;
    busy.current = false;
    setRunning(false);
  };

  return { running, ratio, status, error, results, run, stop, reset: () => { stop(); clear(); } };
}

export const MediaJobControls: React.FC<{
  job: MediaJob;
  label: string;
  disabled: boolean;
  onRun: () => void;
}> = ({ job, label, disabled, onRun }) => {
  const percent = Math.round(job.ratio * 100);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <PrimaryButton onClick={onRun} disabled={disabled || job.running} busy={job.running} busyLabel="Working…">
          {label}
        </PrimaryButton>
        {job.running && (
          <button
            type="button"
            onClick={job.stop}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-2 text-xs font-medium hover:border-[var(--accent)]"
          >
            Stop
          </button>
        )}
      </div>
      {job.running && (
        <div className="space-y-1.5">
          <div className="flex justify-between gap-3 text-xs text-[var(--text-secondary)]">
            <span role="status" className="min-w-0 break-words">{job.status}</span>
            <span className="tabular-nums">{percent}%</span>
          </div>
          <div
            role="progressbar"
            aria-label="Conversion progress"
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
  );
};

/** Plays the result when there is a single one that browsers can show. */
export const MediaResultPreview: React.FC<{ items: DownloadItem[] }> = ({ items }) => {
  if (items.length !== 1) return null;
  const { name, url } = items[0];
  const box = 'max-h-72 w-full rounded-lg border border-[var(--border-subtle)] bg-black object-contain';
  if (/\.(mp4|webm)$/.test(name)) return <video controls src={url} className={box} />;
  if (/\.(mp3|wav|m4a|ogg|flac)$/.test(name)) return <audio controls src={url} className="w-full" />;
  if (name.endsWith('.gif')) return <img src={url} alt="Converted GIF" className={box} />;
  return null;
};

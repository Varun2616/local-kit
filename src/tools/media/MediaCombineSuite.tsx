import React, { useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import { ResultBar } from '../../components/ResultBar';
import { ErrorCallout, Panel, Slider, Toggle } from '../../components/ui/Controls';
import { addAudioToVideo, addSubtitlesToVideo, joinVideos } from '../../engines/convert';
import { fileBaseName } from '../../engines/image';
import { createDownloadItem } from '../../utils/download';
import { MediaJobControls, MediaResultPreview, useMediaJob } from './useMediaJob';

export type MediaCombineMode = 'video-joiner' | 'add-audio-to-video' | 'add-subtitles-to-video';

const VIDEO_ACCEPT = 'video/*,.mp4,.webm,.mov,.mkv,.avi,.m4v';
const HINT = 'Processed on this device. Your files are never uploaded.';

export const MediaCombineSuite: React.FC<{ mode: MediaCombineMode }> = ({ mode }) => {
  const [videos, setVideos] = useState<File[]>([]);
  const [extras, setExtras] = useState<File[]>([]);
  const [keepOriginal, setKeepOriginal] = useState(true);
  const [volume, setVolume] = useState(60);
  const job = useMediaJob();
  const joining = mode === 'video-joiner';
  const withAudio = mode === 'add-audio-to-video';

  const changeVideos = (next: File[]) => {
    job.reset();
    setVideos(next);
  };
  const moveUp = (index: number) => {
    const next = [...videos];
    [next[index - 1], next[index]] = [next[index], next[index - 1]];
    changeVideos(next);
  };

  const run = () =>
    job.run(async (step) => {
      const base = fileBaseName(videos[0].name);
      if (joining) {
        step.status(`Joining ${videos.length} videos…`);
        const out = await joinVideos(videos, 'balanced', step.progress);
        step.add(createDownloadItem(out.data, `${base}-joined.mp4`, out.mimeType));
      } else if (withAudio) {
        step.status('Adding the sound…');
        const out = await addAudioToVideo(videos[0], extras[0], { keepOriginal, volume }, step.progress);
        step.add(createDownloadItem(out.data, `${base}-with-audio.${out.ext}`, out.mimeType));
      } else {
        step.status('Adding the subtitles…');
        const out = await addSubtitlesToVideo(videos[0], extras[0], step.progress);
        step.add(createDownloadItem(out.data, `${base}-subtitled.${out.ext}`, out.mimeType));
      }
    });

  return (
    <div className="space-y-4">
      <FileDropzone
        files={videos}
        onFilesChange={changeVideos}
        accept={VIDEO_ACCEPT}
        multiple={joining}
        label={joining ? 'Drop two or more videos' : 'Drop a video'}
        hint={HINT}
      />
      {!joining && (
        <FileDropzone
          files={extras}
          onFilesChange={(next) => {
            job.reset();
            setExtras(next);
          }}
          accept={withAudio ? 'audio/*,.mp3,.wav,.m4a,.ogg,.opus,.flac,.aac' : '.srt,.vtt,.ass'}
          label={withAudio ? 'Drop the music or voice-over' : 'Drop the subtitle file (SRT or VTT)'}
          hint={HINT}
        />
      )}

      {joining && videos.length > 1 && (
        <Panel title="Playing order" description="Every clip is fitted into the frame size of the first one.">
          <ol className="space-y-1.5">
            {videos.map((file, index) => (
              <li key={`${file.name}-${index}`} className="flex items-center justify-between gap-3 text-sm">
                <span className="min-w-0 truncate">{index + 1}. {file.name}</span>
                {index > 0 && (
                  <button
                    type="button"
                    onClick={() => moveUp(index)}
                    disabled={job.running}
                    aria-label={`Move ${file.name} up`}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs hover:border-[var(--accent)] disabled:opacity-40"
                  >
                    <ArrowUp className="h-3 w-3" /> Move up
                  </button>
                )}
              </li>
            ))}
          </ol>
        </Panel>
      )}

      <Panel title={joining ? 'Join' : withAudio ? 'Sound settings' : 'Add subtitles'}>
        <div className="space-y-4">
          {withAudio && (
            <>
              <Toggle
                label="Keep the video's own sound"
                checked={keepOriginal}
                onChange={setKeepOriginal}
                hint="Off replaces it with the new sound."
              />
              <Slider label="Volume of the new sound" value={volume} min={0} max={200} step={5} unit="%" onChange={setVolume} />
            </>
          )}
          {mode === 'add-subtitles-to-video' && (
            <p className="text-xs text-[var(--text-secondary)]">
              The subtitles become a track that can be switched on and off in players such as VLC. They are not drawn
              into the picture, so apps like WhatsApp and Instagram will not show them.
            </p>
          )}
          <MediaJobControls
            job={job}
            label={joining ? 'Join videos' : withAudio ? 'Add sound' : 'Add subtitles'}
            disabled={joining ? videos.length < 2 : videos.length === 0 || extras.length === 0}
            onRun={() => void run()}
          />
        </div>
      </Panel>
      <ErrorCallout message={job.error} />
      <MediaResultPreview items={job.results} />
      {job.results.length > 0 && <ResultBar items={job.results} zipName="video.zip" />}
    </div>
  );
};

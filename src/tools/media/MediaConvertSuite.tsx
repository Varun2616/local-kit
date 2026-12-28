import React, { useState } from 'react';
import { FileDropzone } from '../../components/FileDropzone';
import { ResultBar } from '../../components/ResultBar';
import { ErrorCallout, Field, Panel, Segmented } from '../../components/ui/Controls';
import { convertMedia, type ConvertQuality } from '../../engines/convert';
import { fileBaseName } from '../../engines/image';
import { releaseFFmpeg } from '../../engines/video';
import { formatLabel, isSubtitleTarget, isVideoTarget, type MediaConversion } from '../../registry/mediaConversions';
import { createDownloadItem } from '../../utils/download';
import { MediaJobControls, MediaResultPreview, useMediaJob } from './useMediaJob';

/** Other endings the same format goes by. */
const ALIASES: Record<string, string> = {
  mp4: ',.m4v', mov: ',.qt', mpg: ',.mpeg', '3gp': ',.3gpp,.3g2', ogg: ',.oga', webm: ',.weba', ass: ',.ssa',
};

export const MediaConvertSuite: React.FC<MediaConversion> = ({ from, to }) => {
  const [files, setFiles] = useState<File[]>([]);
  const [quality, setQuality] = useState<ConvertQuality>('balanced');
  const job = useMediaJob();
  const lossless = to === 'wav' || to === 'flac' || isSubtitleTarget(to);

  const convert = () =>
    job.run(async (step) => {
      const used = new Set<string>();
      const failed: string[] = [];
      for (const [index, file] of files.entries()) {
        const base = fileBaseName(file.name);
        let name = `${base}.${to}`;
        for (let n = 2; used.has(name); n++) name = `${base} (${n}).${to}`;
        used.add(name);
        step.status(`Converting ${file.name}${files.length > 1 ? ` (${index + 1} of ${files.length})` : ''}…`);
        try {
          const out = await convertMedia(file, to, quality, (r) => step.progress((index + r) / files.length));
          if (!step.active()) return;
          step.add(createDownloadItem(out.data, name, out.mimeType));
        } catch (e) {
          // One bad file must not lose the rest of the batch.
          if (!step.active()) return;
          releaseFFmpeg(); // a crash can leave it unusable for the next file
          failed.push(`${file.name}: ${e instanceof Error ? e.message : 'could not be converted.'}`);
        }
      }
      if (failed.length > 0) step.fail(failed.join('\n'));
    });

  return (
    <div className="space-y-4">
      <FileDropzone
        files={files}
        onFilesChange={(next) => {
          job.reset();
          setFiles(next);
        }}
        accept={`.${from}${ALIASES[from] ?? ''}`}
        multiple
        label={`Drop ${formatLabel(from)} files`}
        hint="Converted on this device. Your files are never uploaded."
      />
      <Panel title={`Convert to ${formatLabel(to)}`}>
        <div className="space-y-4">
          {!lossless && (
            <Field label="Quality">
              <Segmented
                ariaLabel="Quality"
                value={quality}
                onChange={setQuality}
                options={[
                  { id: 'high', label: 'Best quality' },
                  { id: 'balanced', label: 'Balanced' },
                  { id: 'small', label: 'Smallest file' },
                ]}
              />
            </Field>
          )}
          {isVideoTarget(to) && (
            <p className="text-xs text-[var(--text-secondary)]">
              {to === 'webm' || to === 'avi'
                ? 'Long videos take a while, because every frame is converted in the browser.'
                : 'Video that already fits is copied without quality loss, which takes seconds. Other video is converted frame by frame and takes longer.'}
            </p>
          )}
          <MediaJobControls
            job={job}
            label={`Convert to ${formatLabel(to)}`}
            disabled={files.length === 0}
            onRun={() => void convert()}
          />
        </div>
      </Panel>
      <div className="whitespace-pre-line break-words">
        <ErrorCallout message={job.error} />
      </div>
      <MediaResultPreview items={job.results} />
      {job.results.length > 0 && !job.running && (
        <ResultBar
          items={job.results}
          sourceBytes={files.length === 1 ? files[0].size : undefined}
          zipName={`converted-${to}.zip`}
        />
      )}
    </div>
  );
};

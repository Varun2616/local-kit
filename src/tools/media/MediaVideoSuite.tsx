import React, { useEffect, useState } from 'react';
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
  Slider,
  StatGrid,
  Toggle,
} from '../../components/ui/Controls';
import { fileBaseName } from '../../engines/image';
import {
  buildAtempoFilter,
  buildCropFilter,
  buildRotateFilter,
  buildScaleFilter,
  buildTrimArgs,
  execVideoCommand,
  extractVideoFrames,
  imagesToGif,
  inspectVideoStreams,
  renderThumbnailContactSheet,
  type AudioExtractFormat,
  type RotatePreset,
  type VideoContainer,
  type VideoStreamSummary,
} from '../../engines/video';
import {
  bundleAndDownloadZip,
  createDownloadItem,
  revokeDownloadItems,
  type DownloadItem,
} from '../../utils/download';
import { formatBytes } from '../../utils/format';

export type MediaVideoMode =
  | 'extract-audio'
  | 'gif-maker-media'
  | 'mute-video'
  | 'video-compress'
  | 'video-converter'
  | 'video-crop'
  | 'video-frames'
  | 'video-inspector'
  | 'video-resize'
  | 'video-rotate'
  | 'video-speed'
  | 'video-thumbnails'
  | 'video-to-gif'
  | 'video-trim';

export const MediaVideoSuite: React.FC<{ mode: MediaVideoMode }> = ({ mode }) => {
  const isGifMaker = mode === 'gif-maker-media';
  const [files, setFiles] = useState<File[]>([]);
  const [videoUrl, setVideoUrl] = useState('');
  const [meta, setMeta] = useState<{ width: number; height: number; duration: number } | null>(null);
  const [streamInfo, setStreamInfo] = useState<VideoStreamSummary | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');
  const [results, setResults] = useState<DownloadItem[]>([]);
  const [outputPreviewUrl, setOutputPreviewUrl] = useState('');
  const [outputMime, setOutputMime] = useState('');

  // Mode controls
  const [extractFmt, setExtractFmt] = useState<AudioExtractFormat>('mp3');
  const [targetContainer, setTargetContainer] = useState<VideoContainer>('mp4');
  const [compressCrf, setCompressCrf] = useState(28);
  const [compressScale, setCompressScale] = useState<'keep' | '1080' | '720' | '480'>('720');
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(5);
  const [trimReencode, setTrimReencode] = useState(false);
  const [cropW, setCropW] = useState(640);
  const [cropH, setCropH] = useState(480);
  const [cropX, setCropX] = useState(0);
  const [cropY, setCropY] = useState(0);
  const [resizeW, setResizeW] = useState(1280);
  const [resizeH, setResizeH] = useState(720);
  const [keepAspect, setKeepAspect] = useState(true);
  const [rotatePreset, setRotatePreset] = useState<RotatePreset>('90cw');
  const [speedRate, setSpeedRate] = useState(1.5);
  const [keepAudioOnSpeed, setKeepAudioOnSpeed] = useState(true);
  const [gifStart, setGifStart] = useState(0);
  const [gifDuration, setGifDuration] = useState(4);
  const [gifFps, setGifFps] = useState(12);
  const [gifWidth, setGifWidth] = useState(480);
  const [framesFps, setFramesFps] = useState(1);
  const [maxFrames, setMaxFrames] = useState(24);
  const [frameFmt, setFrameFmt] = useState<'png' | 'jpg'>('png');
  const [thumbCount, setThumbCount] = useState(6);

  useEffect(() => () => revokeDownloadItems(results), [results]);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  useEffect(() => {
    return () => {
      if (outputPreviewUrl) URL.revokeObjectURL(outputPreviewUrl);
    };
  }, [outputPreviewUrl]);

  useEffect(() => {
    setError('');
    setMeta(null);
    setStreamInfo(null);
    setProgress(0);
    setStatusMsg('');
    setResults((prev) => {
      revokeDownloadItems(prev);
      return [];
    });
    setOutputPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return '';
    });
    setVideoUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return '';
    });

    if (files.length === 0) return;
    const first = files[0];
    if (first.type.startsWith('video/') || /\.(mp4|webm|mov|mkv|avi|m4v)$/i.test(first.name)) {
      const url = URL.createObjectURL(first);
      setVideoUrl(url);
    }
  }, [files]);

  const handleLoadedMeta = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    const v = e.currentTarget;
    const w = v.videoWidth || 1280;
    const h = v.videoHeight || 720;
    const d = Number.isFinite(v.duration) ? Number(v.duration.toFixed(2)) : 10;
    setMeta({ width: w, height: h, duration: d });
    setTrimStart(0);
    setTrimEnd(d);
    setCropW(Math.max(64, Math.floor(w * 0.75) & ~1));
    setCropH(Math.max(64, Math.floor(h * 0.75) & ~1));
    setCropX(Math.floor(w * 0.125));
    setCropY(Math.floor(h * 0.125));
    setResizeW(Math.min(w, 1280) & ~1);
    setResizeH(Math.min(h, 720) & ~1);
    setGifDuration(Math.min(6, Math.max(1, d)));
  };

  const pushOutput = (items: DownloadItem[], previewData?: Uint8Array, mime?: string) => {
    setResults((prev) => {
      revokeDownloadItems(prev);
      return items;
    });
    if (previewData && mime) {
      setOutputMime(mime);
      setOutputPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(new Blob([previewData.slice()], { type: mime }));
      });
    }
  };

  const onProg = (ratio: number, message?: string) => {
    setProgress(Math.round(ratio * 100));
    if (message) setStatusMsg(message);
    else setStatusMsg(`Processing locally via FFmpeg WASM (${Math.round(ratio * 100)}%)…`);
  };

  const runTool = async () => {
    if (files.length === 0) {
      setError('Select a media file first.');
      return;
    }
    setError('');
    setRunning(true);
    setProgress(0);
    setStatusMsg('Initializing local FFmpeg worker…');

    try {
      const file = files[0];
      const base = fileBaseName(file.name);

      if (mode === 'video-inspector') {
        const summary = await inspectVideoStreams(file, onProg);
        setStreamInfo(summary);
        const report = [
          `File: ${file.name} (${formatBytes(file.size)})`,
          `Duration: ${summary.duration}`,
          `Bitrate: ${summary.bitrate}`,
          `Video Stream: ${summary.videoCodec} (${summary.resolution}, ${summary.fps})`,
          `Audio Stream: ${summary.audioCodec}`,
          '',
          summary.rawLog,
        ].join('\n');
        pushOutput([createDownloadItem(report, `${base}-streams.txt`, 'text/plain')]);
        return;
      }

      if (mode === 'mute-video') {
        const out = await execVideoCommand(
          file,
          targetContainer === 'webm' ? 'webm' : 'mp4',
          (inName, outName) => ['-i', inName, '-an', '-c:v', 'copy', outName],
          onProg,
        );
        pushOutput([createDownloadItem(out.data, `${base}-muted.${targetContainer === 'webm' ? 'webm' : 'mp4'}`, out.mimeType)], out.data, out.mimeType);
        return;
      }

      if (mode === 'extract-audio') {
        const codecArgs =
          extractFmt === 'wav'
            ? ['-vn', '-acodec', 'pcm_s16le']
            : extractFmt === 'mp3'
              ? ['-vn', '-c:a', 'libmp3lame', '-q:a', '2']
              : extractFmt === 'm4a'
                ? ['-vn', '-c:a', 'aac', '-b:a', '192k']
                : ['-vn', '-c:a', 'libvorbis', '-q:a', '5'];
        const out = await execVideoCommand(file, extractFmt, (i, o) => ['-i', i, ...codecArgs, o], onProg);
        pushOutput([createDownloadItem(out.data, `${base}.${extractFmt}`, out.mimeType)], out.data, out.mimeType);
        return;
      }

      if (mode === 'video-trim') {
        if (trimEnd <= trimStart) throw new Error('End time must be greater than start time.');
        const ext = targetContainer === 'webm' ? 'webm' : 'mp4';
        const out = await execVideoCommand(
          file,
          ext,
          (i, o) => buildTrimArgs(i, o, trimStart, trimEnd, trimReencode),
          onProg,
        );
        pushOutput([createDownloadItem(out.data, `${base}-trimmed.${ext}`, out.mimeType)], out.data, out.mimeType);
        return;
      }

      if (mode === 'video-crop') {
        const vf = buildCropFilter(cropW, cropH, cropX, cropY);
        const out = await execVideoCommand(
          file,
          'mp4',
          (i, o) => ['-i', i, '-vf', vf, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-c:a', 'copy', o],
          onProg,
        );
        pushOutput([createDownloadItem(out.data, `${base}-cropped.mp4`, out.mimeType)], out.data, out.mimeType);
        return;
      }

      if (mode === 'video-resize') {
        const vf = buildScaleFilter(resizeW, keepAspect ? 'auto' : resizeH);
        const out = await execVideoCommand(
          file,
          'mp4',
          (i, o) => ['-i', i, '-vf', vf, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-c:a', 'copy', o],
          onProg,
        );
        pushOutput([createDownloadItem(out.data, `${base}-${resizeW}px.mp4`, out.mimeType)], out.data, out.mimeType);
        return;
      }

      if (mode === 'video-rotate') {
        const vf = buildRotateFilter(rotatePreset);
        const out = await execVideoCommand(
          file,
          'mp4',
          (i, o) => ['-i', i, '-vf', vf, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-c:a', 'copy', o],
          onProg,
        );
        pushOutput([createDownloadItem(out.data, `${base}-${rotatePreset}.mp4`, out.mimeType)], out.data, out.mimeType);
        return;
      }

      if (mode === 'video-speed') {
        const ptsFactor = (1 / Math.max(0.25, Math.min(4, speedRate))).toFixed(4);
        const atempo = buildAtempoFilter(speedRate);
        const args = keepAudioOnSpeed
          ? (i: string, o: string) => [
              '-i',
              i,
              '-filter:v',
              `setpts=${ptsFactor}*PTS`,
              '-filter:a',
              atempo,
              '-c:v',
              'libx264',
              '-preset',
              'veryfast',
              '-crf',
              '22',
              '-c:a',
              'aac',
              o,
            ]
          : (i: string, o: string) => [
              '-i',
              i,
              '-filter:v',
              `setpts=${ptsFactor}*PTS`,
              '-an',
              '-c:v',
              'libx264',
              '-preset',
              'veryfast',
              '-crf',
              '22',
              o,
            ];
        const out = await execVideoCommand(file, 'mp4', args, onProg);
        pushOutput([createDownloadItem(out.data, `${base}-${speedRate}x.mp4`, out.mimeType)], out.data, out.mimeType);
        return;
      }

      if (mode === 'video-compress') {
        const vf =
          compressScale === 'keep' ? [] : ['-vf', `scale=-2:${compressScale}`];
        const out = await execVideoCommand(
          file,
          'mp4',
          (i, o) => [
            '-i',
            i,
            ...vf,
            '-c:v',
            'libx264',
            '-preset',
            'veryfast',
            '-crf',
            String(compressCrf),
            '-c:a',
            'aac',
            '-b:a',
            '128k',
            '-movflags',
            '+faststart',
            o,
          ],
          onProg,
        );
        pushOutput([createDownloadItem(out.data, `${base}-compressed.mp4`, out.mimeType)], out.data, out.mimeType);
        return;
      }

      if (mode === 'video-converter') {
        const vCodec =
          targetContainer === 'webm'
            ? ['-c:v', 'libvpx', '-b:v', '1M', '-c:a', 'libvorbis']
            : targetContainer === 'avi'
              ? ['-c:v', 'mpeg4', '-q:v', '5', '-c:a', 'libmp3lame']
              : ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-c:a', 'aac'];
        const out = await execVideoCommand(file, targetContainer, (i, o) => ['-i', i, ...vCodec, o], onProg);
        pushOutput([createDownloadItem(out.data, `${base}.${targetContainer}`, out.mimeType)], out.data, out.mimeType);
        return;
      }

      if (mode === 'video-to-gif' || (mode === 'gif-maker-media' && files.length === 1 && file.type.startsWith('video/'))) {
        const w = Math.max(120, Math.round(gifWidth) & ~1);
        const vf = `fps=${Math.max(1, Math.min(30, gifFps))},scale=${w}:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=256[p];[s1][p]paletteuse=dither=bayer`;
        const out = await execVideoCommand(
          file,
          'gif',
          (i, o) => ['-ss', String(Math.max(0, gifStart)), '-t', String(Math.max(0.5, gifDuration)), '-i', i, '-vf', vf, o],
          onProg,
        );
        pushOutput([createDownloadItem(out.data, `${base}.gif`, 'image/gif')], out.data, 'image/gif');
        return;
      }

      if (mode === 'gif-maker-media') {
        const imageFiles = files.filter((f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|bmp)$/i.test(f.name));
        const gifBytes = await imagesToGif(imageFiles, gifFps, gifWidth, onProg);
        pushOutput([createDownloadItem(gifBytes, `animated-${Date.now()}.gif`, 'image/gif')], gifBytes, 'image/gif');
        return;
      }

      if (mode === 'video-frames') {
        const extracted = await extractVideoFrames(file, framesFps, maxFrames, frameFmt, onProg);
        if (extracted.length === 0) throw new Error('No video frames were extracted.');
        const items = extracted.map((f) => createDownloadItem(f.data, f.name, f.mimeType));
        pushOutput(items);
        return;
      }

      if (mode === 'video-thumbnails') {
        const dur = Math.max(1, meta?.duration ?? 10);
        const targetFps = Math.max(0.1, thumbCount / dur);
        const extracted = await extractVideoFrames(file, targetFps, thumbCount, 'jpg', onProg);
        if (extracted.length === 0) throw new Error('No frames extracted for thumbnails.');
        const sheet = await renderThumbnailContactSheet(extracted, Math.min(3, thumbCount));
        const items = [
          createDownloadItem(sheet, `${base}-contact-sheet.png`, 'image/png'),
          ...extracted.map((f, idx) => createDownloadItem(f.data, `${base}-thumb-${idx + 1}.jpg`, f.mimeType)),
        ];
        pushOutput(items, new Uint8Array(await sheet.arrayBuffer()), 'image/png');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Video operation failed.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-4">
      <FileDropzone
        files={files}
        onFilesChange={setFiles}
        accept={isGifMaker ? 'image/*,video/*,.mp4,.webm,.mov,.png,.jpg,.webp' : 'video/*,.mp4,.webm,.mov,.mkv,.avi,.m4v'}
        multiple={isGifMaker}
        label={isGifMaker ? 'Drop multiple images or a video clip' : 'Drop a video file (MP4, WebM, MOV, MKV, AVI)'}
        hint="Transcoded offline in browser memory with FFmpeg WebAssembly — zero uploads."
      />

      {error && <ErrorCallout message={error} />}

      {videoUrl && (
        <Panel title="Source preview">
          <video controls src={videoUrl} onLoadedMetadata={handleLoadedMeta} className="max-h-72 w-full rounded-lg border border-[var(--border-subtle)] bg-black" />
          {meta && files[0] && (
            <StatGrid
              items={[
                { label: 'Resolution', value: `${meta.width} × ${meta.height}` },
                { label: 'Duration', value: `${meta.duration} s` },
                { label: 'Input size', value: formatBytes(files[0].size) },
              ]}
            />
          )}
        </Panel>
      )}

      {files.length > 0 && (
        <Panel title="Parameters">
          {mode === 'extract-audio' && (
            <Segmented
              value={extractFmt}
              onChange={setExtractFmt}
              options={[
                { id: 'mp3', label: 'MP3' },
                { id: 'wav', label: 'WAV (lossless)' },
                { id: 'm4a', label: 'M4A (AAC)' },
                { id: 'ogg', label: 'OGG (Vorbis)' },
              ]}
            />
          )}

          {mode === 'video-converter' && (
            <Segmented
              value={targetContainer}
              onChange={setTargetContainer}
              options={[
                { id: 'mp4', label: 'MP4 (H.264)' },
                { id: 'webm', label: 'WebM (VP8)' },
                { id: 'mov', label: 'MOV' },
                { id: 'mkv', label: 'MKV' },
                { id: 'avi', label: 'AVI' },
              ]}
            />
          )}

          {mode === 'video-compress' && (
            <>
              <Slider label={`Quality CRF (${compressCrf} — higher = smaller file)`} value={compressCrf} min={18} max={40} step={1} onChange={setCompressCrf} />
              <Segmented
                value={compressScale}
                onChange={setCompressScale}
                options={[
                  { id: 'keep', label: 'Original resolution' },
                  { id: '1080', label: '1080p' },
                  { id: '720', label: '720p' },
                  { id: '480', label: '480p' },
                ]}
              />
            </>
          )}

          {mode === 'video-trim' && (
            <>
              <Grid2>
                <NumberField label="Start (sec)" value={trimStart} min={0} max={Math.max(0, trimEnd - 0.1)} step={0.1} onChange={setTrimStart} />
                <NumberField label="End (sec)" value={trimEnd} min={Math.max(0.1, trimStart + 0.1)} step={0.1} onChange={setTrimEnd} />
              </Grid2>
              <Toggle label="Re-encode H.264 for frame-accurate cut (slower than stream copy)" checked={trimReencode} onChange={setTrimReencode} />
            </>
          )}

          {mode === 'video-crop' && (
            <Grid2>
              <NumberField label="Crop width" value={cropW} min={16} step={2} onChange={setCropW} />
              <NumberField label="Crop height" value={cropH} min={16} step={2} onChange={setCropH} />
              <NumberField label="Offset X" value={cropX} min={0} step={2} onChange={setCropX} />
              <NumberField label="Offset Y" value={cropY} min={0} step={2} onChange={setCropY} />
            </Grid2>
          )}

          {mode === 'video-resize' && (
            <>
              <Grid2>
                <NumberField label="Target width (px)" value={resizeW} min={64} max={3840} step={2} onChange={setResizeW} />
                <NumberField label="Target height (px)" value={resizeH} min={64} max={2160} step={2} onChange={setResizeH} />
              </Grid2>
              <Toggle label="Preserve original aspect ratio automatically (-2)" checked={keepAspect} onChange={setKeepAspect} />
            </>
          )}

          {mode === 'video-rotate' && (
            <Segmented
              value={rotatePreset}
              onChange={setRotatePreset}
              options={[
                { id: '90cw', label: '90° CW' },
                { id: '90ccw', label: '90° CCW' },
                { id: '180', label: '180°' },
                { id: 'hflip', label: 'Flip Horizontal' },
                { id: 'vflip', label: 'Flip Vertical' },
              ]}
            />
          )}

          {mode === 'video-speed' && (
            <>
              <Slider label={`Speed (${speedRate}×)`} value={speedRate} min={0.25} max={4} step={0.25} onChange={setSpeedRate} />
              <Toggle label="Time-stretch audio track to match new speed" checked={keepAudioOnSpeed} onChange={setKeepAudioOnSpeed} />
            </>
          )}

          {(mode === 'video-to-gif' || mode === 'gif-maker-media') && (
            <Grid2>
              {mode === 'video-to-gif' && (
                <>
                  <NumberField label="Start (sec)" value={gifStart} min={0} step={0.2} onChange={setGifStart} />
                  <NumberField label="Duration (sec)" value={gifDuration} min={0.5} max={20} step={0.5} onChange={setGifDuration} />
                </>
              )}
              <Slider label={`GIF FPS (${gifFps})`} value={gifFps} min={2} max={24} step={1} onChange={setGifFps} />
              <Slider label={`Max width (${gifWidth}px)`} value={gifWidth} min={160} max={960} step={20} onChange={setGifWidth} />
            </Grid2>
          )}

          {mode === 'video-frames' && (
            <Grid2>
              <Slider label={`Capture rate (${framesFps} fps)`} value={framesFps} min={0.2} max={10} step={0.2} onChange={setFramesFps} />
              <NumberField label="Max frames" value={maxFrames} min={1} max={120} step={1} onChange={setMaxFrames} />
              <Segmented
                value={frameFmt}
                onChange={setFrameFmt}
                options={[
                  { id: 'png', label: 'PNG' },
                  { id: 'jpg', label: 'JPEG' },
                ]}
              />
            </Grid2>
          )}

          {mode === 'video-thumbnails' && (
            <Slider label={`Thumbnails (${thumbCount})`} value={thumbCount} min={2} max={12} step={1} onChange={setThumbCount} />
          )}

          {mode === 'mute-video' && (
            <Callout tone="info">Strips audio tracks losslessly via stream copy without re-encoding video frames.</Callout>
          )}

          {running && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-[var(--text-secondary)]">
                <span>{statusMsg}</span>
                <span className="font-mono">{progress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                <div className="h-full bg-[var(--accent)] transition-all" style={{ width: `${Math.max(4, progress)}%` }} />
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <PrimaryButton onClick={runTool} disabled={running}>
              {running ? 'Processing…' : mode === 'video-inspector' ? 'Inspect streams with FFmpeg' : 'Run locally'}
            </PrimaryButton>
            {results.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  void bundleAndDownloadZip(
                    results.map((r) => ({ name: r.name, data: r.blob })),
                    `${files[0] ? fileBaseName(files[0].name) : 'media'}-bundle.zip`,
                  )
                }
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-2 text-sm font-medium hover:border-[var(--accent)]"
              >
                Download all as ZIP ({results.length})
              </button>
            )}
          </div>
        </Panel>
      )}

      {streamInfo && (
        <Panel title="FFmpeg stream inspection">
          <StatGrid
            items={[
              { label: 'Duration', value: streamInfo.duration },
              { label: 'Bitrate', value: streamInfo.bitrate },
              { label: 'Video codec', value: streamInfo.videoCodec },
              { label: 'Resolution', value: streamInfo.resolution },
              { label: 'Frame rate', value: streamInfo.fps },
              { label: 'Audio codec', value: streamInfo.audioCodec },
            ]}
          />
          <pre className="max-h-56 overflow-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-mono text-[11px] text-[var(--text-secondary)]">
            {streamInfo.rawLog}
          </pre>
        </Panel>
      )}

      {outputPreviewUrl && (
        <Panel title="Result preview">
          {outputMime.startsWith('audio/') ? (
            <audio controls src={outputPreviewUrl} className="w-full" />
          ) : outputMime.startsWith('image/') ? (
            <img src={outputPreviewUrl} alt="Processed result preview" className="max-h-96 rounded-lg border border-[var(--border-subtle)]" />
          ) : (
            <video controls src={outputPreviewUrl} className="max-h-96 w-full rounded-lg border border-[var(--border-subtle)] bg-black" />
          )}
        </Panel>
      )}

      {results.length > 0 && <ResultBar items={results} onClear={() => setResults([])} />}
    </div>
  );
};

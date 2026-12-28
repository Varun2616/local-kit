/**
 * Format conversion, joining and track adding for video, audio and subtitle files, run by the
 * FFmpeg engine in video.ts. Video that already fits the new container is copied, not re-encoded.
 */
import { isAudioTarget, isSubtitleTarget, type ConversionTarget } from '../registry/mediaConversions';
import { execMediaCommand, execVideoCommand, inspectVideoStreams, type VideoStreamSummary } from './video';

export type ConvertQuality = 'high' | 'balanced' | 'small';
type Progress = (ratio: number, message?: string) => void;
type Output = { data: Uint8Array; mimeType: string };

const pick = (quality: ConvertQuality, high: string, balanced: string, small: string) =>
  ({ high, balanced, small })[quality];

/** H.264 needs even dimensions and 4:2:0 colour to play everywhere. */
const EVEN_SIZE = 'scale=trunc(iw/2)*2:trunc(ih/2)*2';

const codecOf = (description: string) => description.trim().split(/[\s,(]/)[0].toLowerCase();

function h264Args(quality: ConvertQuality): string[] {
  return ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', pick(quality, '18', '23', '28'), '-pix_fmt', 'yuv420p'];
}

const aacArgs = (quality: ConvertQuality) => ['-c:a', 'aac', '-b:a', pick(quality, '256k', '160k', '96k')];
const vorbisArgs = (quality: ConvertQuality) => ['-c:a', 'libvorbis', '-q:a', pick(quality, '7', '5', '2')];

function audioArgs(to: ConversionTarget, quality: ConvertQuality): string[] {
  switch (to) {
    case 'mp3':
      return ['-c:a', 'libmp3lame', '-b:a', pick(quality, '320k', '192k', '128k')];
    case 'm4a':
      return aacArgs(quality);
    case 'ogg':
      return vorbisArgs(quality);
    case 'flac':
      return ['-c:a', 'flac'];
    default:
      return ['-c:a', 'pcm_s16le'];
  }
}

/** True when the video track can move into MP4, MOV or MKV as it is. */
export function canCopyVideo(info: Pick<VideoStreamSummary, 'videoCodec' | 'rawLog'>): boolean {
  return codecOf(info.videoCodec) === 'h264' && /Video: h264[^\n]*\byuvj?420p\b/.test(info.rawLog);
}

function videoArgs(to: ConversionTarget, quality: ConvertQuality, info: VideoStreamSummary): string[] {
  const tracks = ['-map', '0:v:0', '-map', '0:a:0?'];
  if (to === 'webm') {
    return [
      ...tracks, '-c:v', 'libvpx', '-deadline', 'realtime', '-cpu-used', '4',
      '-crf', pick(quality, '8', '15', '30'), '-b:v', pick(quality, '5M', '2M', '800k'),
      '-pix_fmt', 'yuv420p', ...vorbisArgs(quality),
    ];
  }
  if (to === 'avi') {
    // AVI has a fixed frame rate; browser recordings claim 1000 fps, so cap it.
    return [
      ...tracks, '-fpsmax', '60', '-c:v', 'mpeg4', '-q:v', pick(quality, '2', '5', '9'),
      '-pix_fmt', 'yuv420p', '-c:a', 'libmp3lame', '-b:a', '192k',
    ];
  }
  const video = canCopyVideo(info) ? ['-c:v', 'copy'] : ['-vf', EVEN_SIZE, ...h264Args(quality)];
  const audio = codecOf(info.audioCodec) === 'aac' ? ['-c:a', 'copy'] : aacArgs(quality);
  return [...tracks, ...video, ...audio, ...(to === 'mkv' ? [] : ['-movflags', '+faststart'])];
}

function gifArgs(quality: ConvertQuality): string[] {
  const fps = pick(quality, '15', '12', '8');
  const width = pick(quality, '640', '480', '320');
  return [
    '-an',
    '-vf',
    `fps=${fps},scale='min(${width},iw)':-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=bayer`,
    '-loop',
    '0',
  ];
}

export async function convertMedia(
  file: File,
  to: ConversionTarget,
  quality: ConvertQuality,
  onProgress?: Progress
): Promise<Output> {
  let args: string[];
  if (isSubtitleTarget(to)) args = [];
  else if (isAudioTarget(to)) args = ['-vn', '-map', '0:a:0', ...audioArgs(to, quality)];
  else if (to === 'gif') args = gifArgs(quality);
  else args = videoArgs(to, quality, await inspectVideoStreams(file, onProgress));
  return execVideoCommand(file, to, (i, o) => ['-i', i, ...args, o], onProgress);
}

/* ------------------------------------------------------------------ */
/* Several inputs                                                      */
/* ------------------------------------------------------------------ */

/** Displayed frame size: phones store portrait video sideways with a rotation note. */
export function displaySize(info: Pick<VideoStreamSummary, 'resolution' | 'rawLog'>): [number, number] {
  const [w, h] = info.resolution.split('x').map(Number);
  if (!w || !h) throw new Error('One of these files has no video track.');
  const angle = Number(/rotation of (-?\d+(?:\.\d+)?) degrees/.exec(info.rawLog)?.[1] ?? 0);
  const even = (value: number) => Math.max(2, value & ~1);
  return Math.abs(Math.round(angle)) % 180 === 90 ? [even(h), even(w)] : [even(w), even(h)];
}

/** Fits every clip into the first clip's frame and gives silent clips a quiet track. */
export function buildJoinFilter(clips: { hasAudio: boolean }[], [w, h]: [number, number]): string {
  const parts = clips.flatMap((clip, i) => [
    `[${i}:v:0]scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,format=yuv420p[v${i}]`,
    // concat pads short sound with silence up to the length of the clip.
    clip.hasAudio
      ? `[${i}:a:0]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo[a${i}]`
      : `anullsrc=r=44100:cl=stereo,atrim=duration=0.1,aformat=sample_fmts=fltp[a${i}]`,
  ]);
  const inputs = clips.map((_, i) => `[v${i}][a${i}]`).join('');
  return `${parts.join(';')};${inputs}concat=n=${clips.length}:v=1:a=1[v][a]`;
}

export async function joinVideos(files: File[], quality: ConvertQuality, onProgress?: Progress): Promise<Output> {
  if (files.length < 2) throw new Error('Add at least two videos to join.');
  const infos: VideoStreamSummary[] = [];
  for (const file of files) infos.push(await inspectVideoStreams(file, onProgress));
  const sizes = infos.map(displaySize);
  const filter = buildJoinFilter(infos.map((i) => ({ hasAudio: i.audioCodec !== 'None' })), sizes[0]);
  return execMediaCommand(
    files,
    'mp4',
    (inputs, o) => [
      ...inputs.flatMap((i) => ['-i', i]),
      '-filter_complex', filter, '-map', '[v]', '-map', '[a]',
      ...h264Args(quality), ...aacArgs(quality), '-movflags', '+faststart', o,
    ],
    onProgress
  );
}

const isWebmVideo = (info: VideoStreamSummary) => ['vp8', 'vp9'].includes(codecOf(info.videoCodec));

/** Lays a sound file under a video: as its only sound, or mixed with the sound already there. */
export async function addAudioToVideo(
  video: File,
  audio: File,
  options: { keepOriginal: boolean; volume: number },
  onProgress?: Progress
): Promise<Output & { ext: string }> {
  const info = await inspectVideoStreams(video, onProgress);
  const webm = isWebmVideo(info);
  const mix = options.keepOriginal && info.audioCodec !== 'None';
  // apad runs forever and -shortest stops with the picture, so the video keeps its full length.
  const music = `[1:a:0]volume=${options.volume / 100},apad`;
  const filter = mix
    ? `${music}[m];[0:a:0]apad[s];[s][m]amix=inputs=2:normalize=0[a]`
    : `${music}[a]`;
  const videoCodec = webm || canCopyVideo(info) ? ['-c:v', 'copy'] : ['-vf', EVEN_SIZE, ...h264Args('balanced')];
  const ext = webm ? 'webm' : 'mp4';
  const output = await execMediaCommand(
    [video, audio],
    ext,
    ([v, a], o) => [
      '-i', v, '-i', a, '-filter_complex', filter, '-map', '0:v:0', '-map', '[a]',
      ...videoCodec, ...(webm ? vorbisArgs('balanced') : aacArgs('balanced')), '-shortest', o,
    ],
    onProgress
  );
  return { ...output, ext };
}

/** Adds subtitles as a track that viewers can turn on and off; picture and sound stay untouched. */
export async function addSubtitlesToVideo(
  video: File,
  subtitles: File,
  onProgress?: Progress
): Promise<Output & { ext: string }> {
  const info = await inspectVideoStreams(video, onProgress);
  const webm = isWebmVideo(info);
  const ext = webm ? 'webm' : 'mp4';
  const videoCodec = webm || canCopyVideo(info) ? ['-c:v', 'copy'] : ['-vf', EVEN_SIZE, ...h264Args('balanced')];
  const audioCodec = webm || codecOf(info.audioCodec) === 'aac' ? ['-c:a', 'copy'] : aacArgs('balanced');
  const output = await execMediaCommand(
    [video, subtitles],
    ext,
    ([v, s], o) => [
      '-i', v, '-i', s, '-map', '0:v:0', '-map', '0:a:0?', '-map', '1:s:0',
      ...videoCodec, ...audioCodec, '-c:s', webm ? 'webvtt' : 'mov_text', '-disposition:s:0', 'default', o,
    ],
    onProgress
  );
  return { ...output, ext };
}

/**
 * Format conversion for video, audio and subtitle files, run by the
 * FFmpeg engine in video.ts. Video that already fits the new container is copied, not re-encoded.
 */
import { isAudioTarget, isSubtitleTarget, type ConversionTarget } from '../registry/mediaConversions';
import { execVideoCommand, inspectVideoStreams, type VideoStreamSummary } from './video';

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

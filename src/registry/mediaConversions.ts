/** Every one-click media conversion. A row here is all a new "X to Y" tool needs. */
export const VIDEO_TARGETS = ['mp4', 'webm', 'mov', 'mkv', 'avi'] as const;
export const AUDIO_TARGETS = ['mp3', 'wav', 'm4a', 'ogg', 'flac'] as const;
export const SUBTITLE_TARGETS = ['srt', 'vtt'] as const;

export type ConversionTarget =
  | (typeof VIDEO_TARGETS)[number]
  | (typeof AUDIO_TARGETS)[number]
  | (typeof SUBTITLE_TARGETS)[number]
  | 'gif';

export interface MediaConversion {
  from: string;
  to: ConversionTarget;
}

const PAIRS: Record<ConversionTarget, string> = {
  // Video
  mp4: 'webm mov mkv avi wmv flv 3gp mpg gif',
  webm: 'mp4 mov gif',
  mov: 'mp4',
  mkv: 'mp4',
  avi: 'mp4',
  gif: 'mp4 webm mov',
  // Sound, from videos as well as audio files
  mp3: 'mp4 webm mov mkv avi m4a wav ogg opus flac aac wma amr',
  wav: 'mp4 webm mp3 m4a ogg flac',
  m4a: 'mp4 mp3 wav',
  ogg: 'mp3 wav',
  flac: 'wav',
  // Subtitles
  srt: 'vtt ass',
  vtt: 'srt',
};

export const MEDIA_CONVERSIONS: Record<string, MediaConversion> = Object.fromEntries(
  (Object.entries(PAIRS) as [ConversionTarget, string][]).flatMap(([to, sources]) =>
    sources.split(' ').map((from) => [`${from}-to-${to}`, { from, to }])
  )
);

export const isVideoTarget = (to: ConversionTarget): boolean => (VIDEO_TARGETS as readonly string[]).includes(to);
export const isAudioTarget = (to: ConversionTarget): boolean => (AUDIO_TARGETS as readonly string[]).includes(to);
export const isSubtitleTarget = (to: ConversionTarget): boolean =>
  (SUBTITLE_TARGETS as readonly string[]).includes(to);

const LABELS: Record<string, string> = { webm: 'WebM', opus: 'Opus' };
export const formatLabel = (ext: string): string => LABELS[ext] ?? ext.toUpperCase();

const VIDEO_SOURCES = 'mp4 webm mov mkv avi wmv flv 3gp mpg'.split(' ');

export function describeConversion({ from, to }: MediaConversion): string {
  const source = formatLabel(from);
  const target = formatLabel(to);
  if (isAudioTarget(to) && VIDEO_SOURCES.includes(from)) {
    return `Save the sound of ${source} videos as ${target} audio files, offline and several at a time.`;
  }
  if (isSubtitleTarget(to)) return `Convert ${source} subtitle files to ${target} with their timing kept, offline.`;
  if (to === 'gif') return `Turn ${source} clips into animated GIFs on your device.`;
  const kind = isAudioTarget(to) ? 'audio files' : from === 'gif' ? 'animations' : 'videos';
  return `Convert ${source} ${kind} to ${target} on your device, several at a time.`;
}

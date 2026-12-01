export interface SocialPlatformSpec {
  id: string;
  label: string;
  width: number;
  height: number;
  note: string;
}

export const SOCIAL_IMAGE_SPECS: Record<string, SocialPlatformSpec> = {
  'instagram-post-image': { id: 'instagram-post-image', label: 'Instagram Post (4:5 / 1:1)', width: 1080, height: 1350, note: '1080×1350 portrait feed' },
  'instagram-story-image': { id: 'instagram-story-image', label: 'Instagram Story / Reel', width: 1080, height: 1920, note: '1080×1920 9:16 vertical' },
  'linkedin-banner-image': { id: 'linkedin-banner-image', label: 'LinkedIn Banner', width: 1584, height: 396, note: '1584×396 profile cover' },
  'linkedin-post-image': { id: 'linkedin-post-image', label: 'LinkedIn Post', width: 1200, height: 627, note: '1200×627 link/post graphic' },
  'x-header-image': { id: 'x-header-image', label: 'X / Twitter Header', width: 1500, height: 500, note: '1500×500 3:1 banner' },
  'x-post-image': { id: 'x-post-image', label: 'X / Twitter Post', width: 1600, height: 900, note: '1600×900 16:9 card' },
  'youtube-banner-image': { id: 'youtube-banner-image', label: 'YouTube Channel Banner', width: 2560, height: 1440, note: '2560×1440 TV/Desktop/Mobile safe' },
  'youtube-thumbnail-image': { id: 'youtube-thumbnail-image', label: 'YouTube Thumbnail', width: 1280, height: 720, note: '1280×720 16:9 HD' },
  'profile-picture-maker': { id: 'profile-picture-maker', label: 'Profile Avatar (Square)', width: 800, height: 800, note: '800×800 crisp circle-safe avatar' },
  'social-image-maker': { id: 'social-image-maker', label: 'Custom Social Graphic', width: 1200, height: 630, note: '1200×630 share image' },
};

export const SOCIAL_LIMITS = [
  { platform: 'X (Free)', limit: 280 },
  { platform: 'Bluesky', limit: 300 },
  { platform: 'Threads', limit: 500 },
  { platform: 'Instagram Caption', limit: 2200 },
  { platform: 'LinkedIn Post', limit: 3000 },
  { platform: 'YouTube Description', limit: 5000 },
];

export function formatHashtags(raw: string, style: 'camel' | 'lower' | 'preserve'): string {
  const tokens = raw
    .split(/[\s,;]+/)
    .map((t) => t.replace(/^#+/, '').replace(/[^\p{L}\p{N}_]/gu, ''))
    .filter(Boolean);

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const tok of tokens) {
    let formatted = tok;
    if (style === 'lower') formatted = tok.toLowerCase();
    else if (style === 'camel') formatted = tok.charAt(0).toUpperCase() + tok.slice(1);
    const key = formatted.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(`#${formatted}`);
    }
  }
  return unique.join(' ');
}

export function formatSocialLineBreaks(text: string, invisibleSpacer = true): string {
  const lines = text.split(/\r?\n/);
  return lines
    .map((line) => {
      const trimmed = line.trimEnd();
      if (trimmed === '' && invisibleSpacer) return '\u2800';
      return trimmed;
    })
    .join('\n');
}

export function splitIntoThread(text: string, maxChars = 280, numbered = true): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const reserve = numbered ? 8 : 0;
  const limit = Math.max(40, maxChars - reserve);

  const chunks: string[] = [];
  let cur = '';
  for (const w of words) {
    const cand = cur ? `${cur} ${w}` : w;
    if (cand.length <= limit) {
      cur = cand;
    } else {
      if (cur) chunks.push(cur);
      cur = w;
    }
  }
  if (cur) chunks.push(cur);
  if (!numbered || chunks.length <= 1) return chunks;
  return chunks.map((c, idx) => `${c} (${idx + 1}/${chunks.length})`);
}

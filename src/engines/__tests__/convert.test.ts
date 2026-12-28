import { describe, expect, it } from 'vitest';
import rawCatalog from '../../../tools-by-category.json';
import { TOOL_BY_SLUG } from '../../registry/catalog';
import { MEDIA_CONVERSIONS } from '../../registry/mediaConversions';
import { canCopyVideo } from '../convert';

describe('media conversions', () => {
  it('lists every conversion in the catalogue with a proper name and description', () => {
    for (const slug of Object.keys(MEDIA_CONVERSIONS)) {
      expect(rawCatalog.media, slug).toContain(slug);
      expect(TOOL_BY_SLUG[slug].description, slug).not.toMatch(/^Offline client-side/);
    }
    expect(TOOL_BY_SLUG['webm-to-mp4'].name).toBe('WebM to MP4');
    expect(TOOL_BY_SLUG['mp4-to-mp3'].description).toContain('sound of MP4 videos');
  });

  it('copies only H.264 video that plays everywhere', () => {
    const info = (videoCodec: string, pixels: string) => ({
      videoCodec,
      rawLog: `Stream #0:0: Video: ${videoCodec}, ${pixels}(tv, bt709), 1920x1080`,
    });
    expect(canCopyVideo(info('h264 (High) (avc1 / 0x31637661)', 'yuv420p'))).toBe(true);
    expect(canCopyVideo(info('h264 (High 10)', 'yuv420p10le'))).toBe(false);
    expect(canCopyVideo(info('hevc (Main)', 'yuv420p'))).toBe(false);
    expect(canCopyVideo(info('vp9 (Profile 0)', 'yuv420p'))).toBe(false);
  });
});

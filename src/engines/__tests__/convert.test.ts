import { describe, expect, it } from 'vitest';
import rawCatalog from '../../../tools-by-category.json';
import { TOOL_BY_SLUG } from '../../registry/catalog';
import { MEDIA_CONVERSIONS } from '../../registry/mediaConversions';
import { buildJoinFilter, canCopyVideo, displaySize } from '../convert';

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

  it('turns sideways phone video upright and keeps sizes even', () => {
    expect(displaySize({ resolution: '1920x1080', rawLog: 'displaymatrix: rotation of -90.00 degrees' })).toEqual([1080, 1920]);
    expect(displaySize({ resolution: '321x181', rawLog: '' })).toEqual([320, 180]);
    expect(() => displaySize({ resolution: 'Unknown', rawLog: '' })).toThrow(/no video/);
  });

  it('gives a silent clip its own quiet track when joining', () => {
    const filter = buildJoinFilter([{ hasAudio: true }, { hasAudio: false }], [640, 360]);
    expect(filter).toContain('[0:a:0]aresample');
    expect(filter).not.toContain('[1:a:0]');
    expect(filter).toContain('[v0][a0][v1][a1]concat=n=2:v=1:a=1[v][a]');
  });
});

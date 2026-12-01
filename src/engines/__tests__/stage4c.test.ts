import { describe, expect, it } from 'vitest';
import { ALL_TOOLS, IMPLEMENTED_SLUGS, getCategoryCounts } from '../../registry/catalog';
import { renderImplementedTool } from '../../registry/toolRoutes';
import {
  buildAtempoFilter,
  buildCropFilter,
  buildRotateFilter,
  buildScaleFilter,
  buildTrimArgs,
  containerMimeType,
  getExtension,
  parseFfmpegStreamInfo,
} from '../video';

describe('Stage 4C final completion (546/546) & video engine helpers', () => {
  it('reaches 546/546 implemented tools across all 12 categories with zero pending tools', () => {
    expect(ALL_TOOLS).toHaveLength(546);
    expect(IMPLEMENTED_SLUGS.size).toBe(546);
    expect(ALL_TOOLS.every((t) => t.implemented)).toBe(true);

    for (const tool of ALL_TOOLS) {
      expect(renderImplementedTool(tool.slug), `${tool.slug} missing route`).not.toBeNull();
      expect(tool.description, `${tool.slug} has stale scheduled description`).not.toContain(
        'scheduled for Stage',
      );
    }

    const counts = getCategoryCounts();
    for (const [cat, c] of Object.entries(counts)) {
      expect(c.implemented, `Category ${cat} has unimplemented tools`).toBe(c.total);
    }
  });

  it('builds safe FFmpeg atempo filter chains across 0.25x..4x rates', () => {
    expect(buildAtempoFilter(1.5)).toBe('atempo=1.5');
    expect(buildAtempoFilter(3)).toBe('atempo=2.0,atempo=1.5');
    expect(buildAtempoFilter(0.25)).toBe('atempo=0.5,atempo=0.5');
  });

  it('builds valid FFmpeg trim, crop, resize, rotate, and extension helpers', () => {
    expect(buildTrimArgs('in.mp4', 'out.mp4', 2.5, 10, false)).toEqual([
      '-ss',
      '2.500',
      '-to',
      '10.000',
      '-i',
      'in.mp4',
      '-c',
      'copy',
      'out.mp4',
    ]);
    expect(buildCropFilter(641, 481, 10, 20)).toBe('crop=640:480:10:20');
    expect(buildScaleFilter(1281, 'auto')).toBe('scale=1280:-2');
    expect(buildRotateFilter('180')).toBe('transpose=1,transpose=1');
    expect(getExtension('clip.MOV')).toBe('mov');
    expect(containerMimeType('gif')).toBe('image/gif');
  });

  it('parses FFmpeg stream metadata logs into structured summary fields', () => {
    const sampleLog = `
      Duration: 00:01:23.45, start: 0.000000, bitrate: 1524 kb/s
      Stream #0:0(und): Video: h264 (High) (avc1 / 0x31637661), yuv420p, 1920x1080 [SAR 1:1 DAR 16:9], 30 fps
      Stream #0:1(eng): Audio: aac (LC) (mp4a / 0x6134706D), 48000 Hz, stereo, fltp, 128 kb/s
    `;
    const parsed = parseFfmpegStreamInfo(sampleLog);
    expect(parsed.duration).toBe('00:01:23.45');
    expect(parsed.bitrate).toBe('1524 kb/s');
    expect(parsed.resolution).toBe('1920x1080');
    expect(parsed.fps).toBe('30 fps');
    expect(parsed.audioCodec).toContain('aac');
  });
});

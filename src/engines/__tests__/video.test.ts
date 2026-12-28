import { describe, expect, it } from 'vitest';
import { explainFailure } from '../video';

describe('FFmpeg failure messages', () => {
  it('explains common failures in plain words', () => {
    expect(explainFailure("Stream map '0:a:0' matches no streams.")).toBe('This file has no audio track.');
    expect(explainFailure("Stream map '0:v:0' matches no streams.")).toBe('This file has no video track.');
    expect(explainFailure('in.webm: Invalid data found when processing input')).toMatch(/damaged/);
    expect(explainFailure('Conversion failed!')).toBeNull();
  });
});

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  SPEECH_MODEL_ID,
  SPEECH_SAMPLE_RATE,
  appendSegments,
  findSpeech,
  formatTimestamp,
  formatTranscript,
  readWindow,
  toSubtitleCues,
  type TranscriptSegment,
} from '../transcribe';

describe('speech-to-text engine', () => {
  it('hears a sentence cut off by the window edge again in the next window', () => {
    const chunks = [
      { timestamp: [0, 12.5] as [number, number], text: ' First.' },
      { timestamp: [12.5, null] as [number, null], text: ' Cut off' },
    ];
    expect(readWindow(chunks, 30, false)).toEqual({
      segments: [{ start: 0, end: 12.5, text: 'First.' }],
      advance: 12.5,
    });
    const last = readWindow(chunks, 20, true);
    expect(last.segments.at(-1)).toEqual({ start: 12.5, end: 20, text: 'Cut off' });
    expect(last.advance).toBe(20);
  });

  it('always moves forward, even when the model returns nothing or one endless sentence', () => {
    expect(readWindow([], 30, false).advance).toBe(30);
    expect(readWindow([{ timestamp: [0, null], text: 'long' }], 30, false)).toEqual({
      segments: [{ start: 0, end: 30, text: 'long' }],
      advance: 30,
    });
    expect(readWindow([{ timestamp: [0, 0], text: 'x' }], 30, false).advance).toBe(30);
  });

  it('skips silence and finds where speech begins', () => {
    const pcm = new Int16Array(SPEECH_SAMPLE_RATE * 3);
    expect(findSpeech(pcm, 0)).toBe(pcm.length);
    pcm.fill(4000, SPEECH_SAMPLE_RATE * 2);
    expect(findSpeech(pcm, 0)).toBe(SPEECH_SAMPLE_RATE * 1.8);
    expect(findSpeech(pcm, SPEECH_SAMPLE_RATE * 2)).toBe(SPEECH_SAMPLE_RATE * 2);
  });

  it('keeps at most two identical lines in a row', () => {
    const line = (start: number): TranscriptSegment => ({ start, end: start + 1, text: 'Thank you.' });
    const all: TranscriptSegment[] = [];
    appendSegments(all, [line(0), line(1), line(2), line(3)]);
    expect(all).toHaveLength(2);
  });

  it('writes valid SRT and VTT', () => {
    const segments = [{ start: 3661.5, end: 3663, text: 'a < b & c' }];
    expect(formatTimestamp(59.9996)).toBe('00:01:00.000');
    expect(formatTranscript(segments, 'srt')).toBe('1\n01:01:01,500 --> 01:01:03,000\na < b & c\n');
    expect(formatTranscript(segments, 'vtt')).toBe(
      'WEBVTT\n\n01:01:01.500 --> 01:01:03.000\na &lt; b &amp; c\n'
    );
    expect(formatTranscript(segments, 'timed')).toBe('[01:01:01] a < b & c');
  });

  it('splits long segments into readable two-line cues without losing words or time', () => {
    const text = Array.from({ length: 60 }, (_, i) => `word${i}`).join(' ');
    const cues = toSubtitleCues([{ start: 10, end: 30, text }]);
    expect(cues.length).toBeGreaterThan(2);
    expect(cues.map((c) => c.text.replace(/\n/g, ' ')).join(' ')).toBe(text);
    expect(cues[0].start).toBe(10);
    expect(cues.at(-1)?.end).toBe(30);
    cues.forEach((cue, i) => {
      expect(cue.text.split('\n').every((line) => line.length <= 42)).toBe(true);
      if (i > 0) expect(cue.start).toBe(cues[i - 1].end);
    });
    const unspaced = toSubtitleCues([{ start: 0, end: 10, text: '語'.repeat(100) }]);
    expect(unspaced.map((c) => c.text.replace(/\n/g, '')).join('')).toBe('語'.repeat(100));
  });

  it('loads the same model folder that the download script fills', () => {
    const script = fs.readFileSync(path.resolve(__dirname, '../../../scripts/fetch-model.mjs'), 'utf8');
    const revision = /REVISION = '([0-9a-f]{40})'/.exec(script)?.[1];
    expect(SPEECH_MODEL_ID).toBe(`whisper-base-${revision?.slice(0, 8)}`);
  });
});

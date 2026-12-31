// @vitest-environment node
import { describe, it, expect } from 'vitest';
import {
  SentenceStreamer,
  splitSentences,
} from '@/lib/flashhead/sentences';
import {
  decodeFrameHeader,
  workerWsUrl,
} from '@/lib/flashhead/protocol';
import { isWavBytes, audioBufferToWav } from '@/lib/flashhead/wav';

describe('SentenceStreamer', () => {
  it('cuts complete sentences as deltas arrive, keeps the tail buffered', () => {
    const s = new SentenceStreamer();
    expect(s.push('The answer is ')).toEqual([]);
    expect(s.push('choice B. Now let us ')).toEqual(['The answer is choice B.']);
    expect(s.push('look at why.')).toEqual([]);
    expect(s.flush()).toEqual(['Now let us look at why.']);
  });

  it('does not cut on decimals, abbreviations, or e.g.', () => {
    const text =
      'Dr. Lee gave 0.5 mg of the drug, e.g. morphine, and the pain eased. ' +
      'That is the key point here.';
    expect(splitSentences(text)).toEqual([
      'Dr. Lee gave 0.5 mg of the drug, e.g. morphine, and the pain eased.',
      'That is the key point here.',
    ]);
  });

  it('handles question marks, exclamations, and closing quotes', () => {
    expect(
      splitSentences('Which finding comes first? The rash appears! He said "watch for it." Then we wait.'),
    ).toEqual([
      'Which finding comes first?',
      'The rash appears!',
      'He said "watch for it."',
      'Then we wait.',
    ]);
  });

  it('does not emit fragments shorter than the minimum', () => {
    const s = new SentenceStreamer();
    expect(s.push('Yes. ')).toEqual([]);
    expect(s.flush()).toEqual(['Yes.']);
  });

  it('one-shot split matches incremental feeding', () => {
    const text =
      'First we check the airway carefully. Then circulation follows next. ' +
      'Finally we reassess the patient fully.';
    const s = new SentenceStreamer();
    const inc: string[] = [];
    for (const ch of text) inc.push(...s.push(ch));
    inc.push(...s.flush());
    expect(inc).toEqual(splitSentences(text));
    expect(inc).toHaveLength(3);
  });
});

describe('protocol', () => {
  it('decodes the 16-byte big-endian frame header', () => {
    const buf = new ArrayBuffer(16 + 3);
    const v = new DataView(buf);
    v.setUint32(0, 2);
    v.setUint32(4, 7);
    v.setUint32(8, 11);
    v.setUint32(12, 1234);
    expect(decodeFrameHeader(buf)).toEqual({
      epoch: 2, seq: 7, frameInSentence: 11, sessionFrame: 1234,
    });
    expect(decodeFrameHeader(new ArrayBuffer(10))).toBeNull();
  });

  it('derives the worker WS URL from a RunPod proxy gateway URL', () => {
    expect(
      workerWsUrl('https://abc123-8000.proxy.runpod.net', 8102),
    ).toBe('wss://abc123-8102.proxy.runpod.net/');
  });

  it('derives the worker WS URL from a direct gateway URL', () => {
    expect(workerWsUrl('http://127.0.0.1:8000', 8101)).toBe(
      'ws://127.0.0.1:8101/',
    );
  });
});

describe('wav', () => {
  it('recognizes RIFF/WAVE magic', () => {
    const wav = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45]);
    expect(isWavBytes(wav)).toBe(true);
    expect(isWavBytes(new Uint8Array([0x49, 0x44, 0x33, 0]))).toBe(false); // ID3
    expect(isWavBytes(new Uint8Array(4))).toBe(false);
  });

  it('encodes an AudioBuffer-shaped object as 16-bit mono WAV', () => {
    const fake = {
      sampleRate: 16000,
      getChannelData: () => new Float32Array([0, 0.5, -0.5, 1]),
    } as unknown as AudioBuffer;
    const out = new DataView(audioBufferToWav(fake));
    expect(out.getUint32(24, true)).toBe(16000); // sample rate
    expect(out.getUint16(22, true)).toBe(1); // mono
    expect(out.getInt16(44, true)).toBe(0);
    expect(out.getInt16(46, true)).toBe(16383); // 0.5 * 0x7fff floor
    expect(out.getInt16(50, true)).toBe(32767); // clamped peak
  });
});

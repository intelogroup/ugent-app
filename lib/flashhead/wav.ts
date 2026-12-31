/**
 * WAV helpers for the FlashHead path.
 *
 * /api/tts-audio returns WAV end-to-end (Kokoro/Piper natively,
 * ElevenLabs PCM with a server-prepended header) — with one fallback:
 * accounts whose ElevenLabs tier downgrades PCM to MP3 get audio/mpeg.
 * The FlashHead worker consumes WAV bytes, so an MP3 reply is decoded
 * and re-encoded to 16-bit mono WAV here. WAV replies pass through
 * untouched.
 */

export function isWavBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 &&
    bytes[3] === 0x46 && // RIFF
    bytes[8] === 0x57 && bytes[9] === 0x41 && bytes[10] === 0x56 &&
    bytes[11] === 0x45 // WAVE
  );
}

/** Encode an AudioBuffer as a 16-bit PCM mono WAV (first channel). */
export function audioBufferToWav(buffer: AudioBuffer): ArrayBuffer {
  const samples = buffer.getChannelData(0);
  const out = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(out);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  v.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, buffer.sampleRate, true);
  v.setUint32(28, buffer.sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  writeStr(36, 'data');
  v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return out;
}

/**
 * Normalize a TTS response body to WAV bytes the worker accepts.
 * `decode` is injected (the component passes ctx.decodeAudioData bound
 * to its playback AudioContext) so this stays unit-testable.
 */
export async function ensureWav(
  bytes: ArrayBuffer,
  decode: (data: ArrayBuffer) => Promise<AudioBuffer>,
): Promise<ArrayBuffer> {
  if (isWavBytes(new Uint8Array(bytes))) return bytes;
  const decoded = await decode(bytes.slice(0));
  return audioBufferToWav(decoded);
}

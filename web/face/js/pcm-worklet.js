/**
 * Dedicated audio-thread processor for 16 kHz mono Int16 PCM capture.
 * Runs off the main UI thread so minimized tabs are less likely to throttle audio.
 */
class Pcm16kProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ratio = sampleRate / 16000;
    this.chunkSamples = 1280; // 80 ms at 16 kHz
    this.buffer = new Int16Array(this.chunkSamples);
    this.offset = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0] || input[0].length === 0) return true;

    const channel = input[0];
    const step = this.ratio;
    for (let i = 0; i < channel.length; i += step) {
      const s = Math.max(-1, Math.min(1, channel[Math.floor(i)]));
      this.buffer[this.offset++] = s < 0 ? s * 0x8000 : s * 0x7fff;

      if (this.offset >= this.chunkSamples) {
        const out = this.buffer.slice(0);
        this.port.postMessage(out.buffer, [out.buffer]);
        this.offset = 0;
      }
    }
    return true;
  }
}

registerProcessor("pcm-16k-processor", Pcm16kProcessor);

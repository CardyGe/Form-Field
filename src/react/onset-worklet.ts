/** The onset analyser, in the audio thread: it hears every sample, however busy the picture is. Sends its hops, 100 a second. */
import { OnsetAnalyser } from './onsets';

declare const sampleRate: number;
declare class AudioWorkletProcessor { readonly port: MessagePort }
declare function registerProcessor(name: string, processor: new () => AudioWorkletProcessor): void;

registerProcessor('onsets', class extends AudioWorkletProcessor {
  private readonly analyser = new OnsetAnalyser(sampleRate);
  private readonly mono = new Float32Array(128);
  process([channels]: Float32Array[][]): boolean {
    this.mono.fill(0);
    for (const channel of channels) for (let i = 0; i < channel.length; i++) this.mono[i] += channel[i] / channels.length;
    this.analyser.push(this.mono, hop => this.port.postMessage(hop));
    return true;
  }
});

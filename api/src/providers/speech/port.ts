/** Every speech provider implements this. Nothing may fall back to a paid provider automatically. */
export interface SpeechProvider {
  readonly name: string
  // The signal aborts when the request runs out of time; pass it to fetch so a paid call stops.
  /** The words spoken in an audio/mp4 recording. The audio is never stored. */
  transcribe(audio: Buffer, signal: AbortSignal): Promise<string>
  /** MP3 audio of the text being spoken. */
  synthesize(text: string, signal: AbortSignal): Promise<Buffer>
}

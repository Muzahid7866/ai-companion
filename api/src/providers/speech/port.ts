/** Every speech provider implements this. Nothing may fall back to a paid provider automatically. */
export interface SpeechProvider {
  readonly name: string
  /** The words spoken in an audio/mp4 recording. The audio is never stored. */
  transcribe(audio: Buffer): Promise<string>
  /** MP3 audio of the text being spoken. */
  synthesize(text: string): Promise<Buffer>
}

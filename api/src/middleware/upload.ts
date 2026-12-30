import busboy from 'busboy'
import type { RequestHandler, Response } from 'express'
import type { ZodType } from 'zod'
import { ApiError } from '../lib/errors.ts'
import { mp4DurationSeconds } from '../lib/mp4.ts'

export const MAX_AUDIO_BYTES = 5 * 1024 * 1024
export const MAX_AUDIO_SECONDS = 30

export type VoiceUpload<T> = { fields: T; audio: Buffer; seconds: number }

/**
 * Reads one multipart `audio` file (audio/mp4, at most 5 MiB and 30 seconds) and the text fields,
 * keeping everything in memory. The whole body is always read before answering, so a rejected
 * upload still gets a clean response.
 */
export function voiceUpload(fieldsSchema: ZodType): RequestHandler {
  return (req, res, next) => {
    let parser: busboy.Busboy
    try {
      parser = busboy({
        headers: req.headers,
        limits: { files: 1, fields: 4, parts: 5, fileSize: MAX_AUDIO_BYTES, fieldSize: 200 },
      })
    } catch {
      return next(new ApiError('INVALID_INPUT', 'Send the recording as multipart form data'))
    }

    const fields: Record<string, string> = {}
    const chunks: Buffer[] = []
    let problem: ApiError | undefined
    let files = 0
    const fail = (error: ApiError) => { problem ??= error }
    // The parser can report an error and then close, but the request is answered once.
    let finished = false
    const finish = (error?: ApiError) => {
      if (finished) return
      finished = true
      if (error) next(error)
      else next()
    }

    parser.on('file', (name, stream, info) => {
      files++
      // A body that ends inside the file errors on this stream; unhandled, it would crash the server.
      stream.on('error', () => fail(new ApiError('INVALID_INPUT', 'The upload could not be read')))
      if (name !== 'audio' || info.mimeType !== 'audio/mp4') {
        fail(new ApiError('INVALID_INPUT', 'Attach one audio/mp4 recording as "audio"'))
        stream.resume()
        return
      }
      stream.on('data', (chunk: Buffer) => { if (!problem) chunks.push(chunk) })
      stream.on('limit', () => fail(new ApiError('TOO_LARGE', 'The recording is over 5 MiB')))
    })
    parser.on('field', (name, value, info) => {
      if (info.valueTruncated || name in fields) fail(new ApiError('INVALID_INPUT', 'Check the submitted fields'))
      fields[name] = value
    })
    for (const event of ['filesLimit', 'fieldsLimit', 'partsLimit'])
      parser.on(event, () => fail(new ApiError('INVALID_INPUT', 'Check the submitted fields')))
    parser.on('error', () => {
      req.unpipe(parser)
      req.resume()
      finish(problem ?? new ApiError('INVALID_INPUT', 'The upload could not be read'))
    })
    parser.on('close', () => {
      if (finished) return
      if (problem) return finish(problem)
      if (files !== 1) return finish(new ApiError('INVALID_INPUT', 'Attach one audio/mp4 recording as "audio"'))
      const result = fieldsSchema.safeParse(fields)
      if (!result.success) return finish(new ApiError('INVALID_INPUT', 'Check the submitted fields'))
      const audio = Buffer.concat(chunks)
      const seconds = mp4DurationSeconds(audio)
      if (seconds === undefined || seconds <= 0)
        return finish(new ApiError('INVALID_INPUT', 'The recording could not be read'))
      if (seconds > MAX_AUDIO_SECONDS)
        return finish(new ApiError('INVALID_INPUT', 'Recordings can be up to 30 seconds'))
      res.locals.upload = { fields: result.data, audio, seconds } satisfies VoiceUpload<unknown>
      finish()
    })
    req.pipe(parser)
  }
}

export function uploaded<T>(res: Response): VoiceUpload<T> {
  if (res.locals.upload === undefined) throw new Error('Route is missing voiceUpload')
  return res.locals.upload as VoiceUpload<T>
}

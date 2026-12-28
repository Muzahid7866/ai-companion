/**
 * Reads the duration from an MP4/M4A file's movie header (moov > mvhd) without decoding audio.
 * Returns undefined when the file is not a readable MP4.
 */
export function mp4DurationSeconds(file: Buffer): number | undefined {
  const moov = findBox(file, 0, file.length, 'moov')
  const mvhd = moov && findBox(file, moov.start, moov.end, 'mvhd')
  if (!mvhd || mvhd.end - mvhd.start < 32) return undefined
  const version = file[mvhd.start]
  let timescale: number
  let duration: number
  if (version === 0) {
    timescale = file.readUInt32BE(mvhd.start + 12)
    duration = file.readUInt32BE(mvhd.start + 16)
  } else if (version === 1 && mvhd.end - mvhd.start >= 44) {
    timescale = file.readUInt32BE(mvhd.start + 20)
    duration = Number(file.readBigUInt64BE(mvhd.start + 24))
  } else {
    return undefined
  }
  return timescale > 0 ? duration / timescale : undefined
}

type Box = { start: number; end: number }

/** Finds a child box by type between start and end; start/end of the result exclude its header. */
function findBox(file: Buffer, start: number, end: number, type: string): Box | undefined {
  let offset = start
  while (offset + 8 <= end) {
    let size = file.readUInt32BE(offset)
    let header = 8
    if (size === 1) {
      if (offset + 16 > end) return undefined
      size = Number(file.readBigUInt64BE(offset + 8))
      header = 16
    } else if (size === 0) {
      size = end - offset
    }
    if (size < header || offset + size > end) return undefined
    if (file.toString('latin1', offset + 4, offset + 8) === type)
      return { start: offset + header, end: offset + size }
    offset += size
  }
  return undefined
}

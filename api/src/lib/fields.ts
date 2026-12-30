import { z } from 'zod'

// Lengths count characters rather than UTF-16 units, matching the database checks.
// PostgreSQL text cannot hold a NUL character.
const fits = (value: string, max: number) => !value.includes('\0') && [...value].length <= max

/** Trimmed text that cannot be blank. */
export const requiredText = (max: number) => z.string().trim().refine(value => value !== '' && fits(value, max))
/** Trimmed text where an empty string means not set. */
export const optionalText = (max: number) => z.string().trim().refine(value => fits(value, max))
/** A real calendar date, YYYY-MM-DD. */
export const dateOnly = z.iso.date().refine(value => value >= '2000-01-01' && value <= '2100-12-31')
/** Query from and to, at most 366 days apart. */
export const dateRange = z.object({ from: dateOnly, to: dateOnly }).strict()
  .refine(({ from, to }) => from <= to && Date.parse(to) - Date.parse(from) <= 366 * 86_400_000)
/** A change needs at least one field. */
export const notEmpty = (value: object) => Object.keys(value).length > 0

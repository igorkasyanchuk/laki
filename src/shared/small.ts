// E150: small helpers many files had a copy of each: one place, one behavior
// a file's size as text: bytes under 1 KB, whole KB under 1 MB, then MB with one digit
export const sizeText = (n: number) => (n < 1024 ? `${n} B` : n < 1 << 20 ? `${Math.round(n / 1024)} KB` : `${(n / (1 << 20)).toFixed(1)} MB`)
// text as a RegExp matches it, itself and nothing else
export const reEsc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
export const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

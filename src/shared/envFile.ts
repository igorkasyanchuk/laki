// F119: an .env-like file's keys, and which ones a repo's example file asks for that nobody set. Names only leave here
const LINE = /^\s*(?:export\s+)?([A-Za-z_][\w.-]*)\s*=(.*)$/
export const envPairs = (text: string) => new Map(text.split(/\r?\n/).flatMap(l => (m => (m ? [[m[1], m[2].trim()] as const] : []))(LINE.exec(l))))
const bare = (v: string) => (m => (m ? m[2] : v.replace(/(^|\s)#.*$/, '').trim()))(/^(["'])(.*?)\1/.exec(v))
const PLACEHOLDER = /^(<.*>|your[-_ ].*|change[-_ ]?me|replace[-_ ].*|x{3,}|\.{3}|todo)$/i
// a key with a default in the example isn't missing, nor one in a comment
export const envMissing = (example: string, has: Iterable<string>) => (had => [...envPairs(example)].flatMap(([k, v]) => (had.has(k) || !(x => !x || PLACEHOLDER.test(x))(bare(v)) ? [] : [k])))(new Set(has))
// a value as one line of the file, quoted when a shell or dotenv would read it as something else
export const envLine = (key: string, value: string) => `${key}=${/^[\w./:@%+,=-]*$/.test(value) ? value : !value.includes("'") ? `'${value}'` : `"${value.replace(/[\\"$`]/g, '\\$&')}"`}`

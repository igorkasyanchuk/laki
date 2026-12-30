// R373: what a program says when the network failed, in English, one place for all (an extension's fetch, a scheduled run,
// an agent's turn): offlineSaid, nothing is reachable (no name resolves, no route); netFail, that or a connection that
// broke, timed out or was refused, which may pass by itself. ponytail: another locale's words read as neither
const OFFLINE = /ENOTFOUND|EAI_AGAIN|getaddrinfo|could not resolve|no route to host|network is (?:unreachable|down)|ENETUNREACH|ENETDOWN|EHOSTUNREACH|error connecting to|check your (?:internet|network) connection|not connected to the internet|unable to connect to (?:api|the api)|\boffline\b/i
const BROKE = /network|unable to access|could not read from remote|timed? ?out|ETIMEDOUT|ECONNRESET|ECONNREFUSED|fetch failed|socket hang up/i
export const offlineSaid = (s: string) => OFFLINE.test(s)
export const netFail = (s: string) => OFFLINE.test(s) || BROKE.test(s)

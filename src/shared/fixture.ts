// S92: what Ship's secret check (daemon/ship.ts shipSecrets) passes over: a value that is no value (a template, a mask,
// a call, a type), and in a test file a password in the URL of a host that is nobody's. Pure (test/fixture.test.ts).
// rest: the text from where the value starts to its line's end (a quoted one: after its quote)

const END = '(?=$|[\\s\'"`;,)\\]}@&/|<\\\\])' // nothing more of the value after it: ${tok}hunter2 is one
const NO_VALUE = new RegExp(
  `^(?:(?:\\$\\{[^}\\n]*\\}[-/:._]?)+|\\$\\([^)\\n]*\\)|\\$[A-Z_][A-Z0-9_]*|[•*]{2,}|<[^<>\\n]*>|(?:string|number|boolean|undefined|null)|(?:process|import\\.meta|Deno)\\.env(?:\\.\\w+!?|\\[['"]\\w+['"]\\])|os\\.(?:environ\\[['"]\\w+['"]\\]|(?:environ\\.get|getenv)\\(['"]\\w+['"]\\)))${END}`,
)
// a call with no text of its own in it: readToken(), await token(id); decode('…') may hold the key. code: the value stands
// bare in code; a quoted one, a URL's password or a token is itself, brackets in it or not ("Tr0ub4dor(3)")
const CALL = /^(?:await\s+)?(?:new\s+)?[A-Za-z_$][\w.$]{0,100}\([^'"`\n]{0,200}\)(?!\w)/
export const placeholder = (rest: string, code = true) => NO_VALUE.test(rest) || (code && CALL.test(rest))
// a file of tests by its path: a folder of them, or its own name
export const testFile = (path: string) => /(?:^|\/)(?:tests?|__tests__|spec)\/|[._](?:test|spec)\.[^/.]+$/.test(path)
// the host after user:password@: one of RFC 2606's (nobody has it), or this Mac
export const reservedHost = (rest: string) => /^[^@\n]*@(?:(?:[\w-]+\.)*(?:test|example|invalid|localhost)|(?:[\w-]+\.)*example\.(?:com|net|org)|127\.0\.0\.1)(?![\w.-])/i.test(rest)

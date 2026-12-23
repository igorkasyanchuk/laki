// A workflow's few words the window needs before its page opens (highlight.ts' colors, the status bar's run): apart from
// workflow.ts, the whole model, which loads with the page
export const BLOCKS = ['start', 'agent', 'llm', 'decide', 'run', 'choice', 'case', 'ask', 'popup', 'action', 'wait', 'save', 'webhook', 'extension', 'bot', 'parallel', 'each', 'call', 'end'] as const
export type BlockKind = (typeof BLOCKS)[number]
// each kind's exits; choice, case and ask have options instead (each its own exit)
export const EXITS: Record<BlockKind, string[]> = { start: ['next'], agent: ['next', 'error'], llm: ['ok', 'error'], bot: ['ok', 'error'], decide: ['ok', 'error'], popup: ['next'], webhook: ['ok', 'error'], run: ['ok', 'fail'], choice: [], case: [], ask: [], action: ['ok', 'error'], wait: ['pass', 'fail'], save: ['ok'], extension: ['ok', 'error'], parallel: ['ok', 'fail'], each: ['ok', 'fail'], call: ['ok', 'fail'], end: [] }
export const WHOLE = new Set(['inputs', 'name', 'ask', 'show', 'else', 'run', 'choice', 'if', 'case', 'from', 'link', 'webhook', 'header', 'question', 'system', 'popup', 'extension', 'workflow', 'each', 'bot', 'schema', 'files', 'form']) // the rest of the line is the value: no · split
export type FlowStatus = 'queued' | 'running' | 'waiting' | 'paused' | 'done' | 'stopped' | 'failed' // queued: past at once, no workspace yet
export const FLOW_ENDED: FlowStatus[] = ['done', 'stopped', 'failed']

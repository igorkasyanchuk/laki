// What a daemon can do, by name (docs/rpc-namespaces.md): its namespaced methods (`note.list`…) and the behaviors the
// renderer gates on. A daemon without caps (before API 150) is judged by its API number, CAP_SINCE's
import type { View } from './types.ts'

// a namespaced name → the flat one the daemon's api table keeps (and every check keyed by a method's name). The daemon
// resolves it first thing in call(), so an alias passes the same checks as its old name
export const RPC_NAMES = {
  'note.list': 'noteList',
  'note.get': 'noteGet',
  'note.new': 'noteNew',
  'note.save': 'noteSave',
  'note.rm': 'noteRm',
  'note.restore': 'noteRestore',
  'note.upload': 'noteUpload',
  'note.file': 'noteFile',
} as const satisfies Record<string, string>
export const oldName = (method: string): string => (Object.hasOwn(RPC_NAMES, method) ? (RPC_NAMES as Record<string, string>)[method] : method)
// the name a client with a view sends: the namespaced one when the daemon's caps list its namespace, else the old one
// (an older daemon, or none read yet)
export const sendAs = (method: string, caps: readonly string[]) => (caps.includes(`ns:${method.split('.')[0]}`) ? method : oldName(method))

// the behaviors the renderer asks about, and the API number each came with: what an older daemon is judged by
export const CAP_SINCE: Record<string, number> = { 'file.ops': 539, 'ws.recap': 538, 'merge.text': 537, 'wake.short': 534, 'bot.due': 533, 'vault.ends': 532, 'opinion.areas': 530, 'shared.boards': 524, 'widget.say': 517, 'art.rm': 511, 'bot.addCap': 510, 'bot.texts': 509, 'todo.set': 502, 'bot.checkin': 500, 'ws.overview': 497, 'sleep.idle': 496, 'review.finish': 493, 'bot.trash': 486, 'bot.queue': 484, 'land.red': 480, 'cut.off': 478, 'art.mark': 476, 'chat.history': 475, 'test.prove': 474, 'room.again': 469, 'sync.back': 466, 'plan.include': 465, 'omni.artifact': 463, 'check.one': 462, 'issues.q': 460, 'script.end': 458, 'bot.slash2': 453, 'ship.steps': 446, 'slack.test': 434, 'shared.task': 427, 'bot.keep': 426, 'bot.fileUndo': 421, 'room.stop': 420, 'bot.slash': 418, 'plan.promote': 417, health: 415, 'bot.pdf': 414, 'local.pull': 397, 'mcp.rules': 396, 'perm.ceiling': 395, 'schedule.effort': 393, 'mail.list': 392, 'queue.all': 390, 'ws.followup': 390, shared: 387, 'canvas.live': 386, 'review.notes': 385, 'ws.hide': 380, 'stack.fold': 379, 'local.models': 378, 'schedule.hooks': 376, 'account.tokenTest': 373, 'schedule.testCheck': 372, 'schedule.check': 370, conflicts: 369, 'project.paths': 368, 'bot.files': 364, 'bot.kit': 363, sync: 362, 'ws.lead': 360, drafts: 359, 'link.pin': 358, 'file.show': 357, consults: 350, 'schedule.bot': 304, 'disk.build': 297, 'schedule.report': 296, 'schedule.away': 295, briefs: 294, desktops: 293, 'own.work': 292, 'schedule.skip': 291, 'pr.body': 285, 'copied': 284, 'pr.rerun': 283, 'handover.fresh': 282, 'spend.time': 281, 'opinion.kept': 280, 'diff.space': 278, 'branch.tidy': 277, 'artifact.pick': 276, 'skill.audit': 274, 'second.opinion': 273, 'term.last': 260, 'issue.view': 249, 'flow.draft': 248, 'ws.stack': 247, 'ws.trash': 246, 'context.excise': 243, projectNew: 230, 'file.db': 228, 'ws.suggest': 228, 'secret.kept': 223, 'prompt.improve': 223, 'pr.heldCi': 223, telegram: 222, 'art.hosts': 220, 'review.steps': 219, 'flow.trustDiff': 218, 'ask.explain': 217, 'ai.credits': 216, 'schedule.copy': 215, 'widget.none': 214, 'usage.where': 213, 'term.allow': 212, 'widget.more': 211, 'term.shell': 210, 'prompt.questions': 209, 'project.mcp': 208, 'answer.say': 207, 'schedule.after': 204, 'goals.own': 205, 'git.tidy': 206, 'always.ask': 201, backup: 200, goals: 199, signin: 199, 'cursor.models': 199, 'kept.artifacts': 199, uninstall: 199, 'skills.loaded': 199, 'agent.versions': 199, 'secret.keep': 198, 'ws.spend': 197, 'archive.dirty': 12, layouts: 60, 'ws.peek': 94, 'project.terminal': 107, 'hooks.seen': 146, 'ship.sheet': 161, 'pr.revert': 179, 'diff.since': 179, 'merge.queue': 180, 'chat.search': 181, 'agent.log': 183, 'touch.id': 184, 'note.restore': 185, 'disk.usage': 186, 'widget.term': 187, 'widget.ui': 188, 'widget.order': 189, 'widget.store': 190, 'kit.term': 191 }
// this build's: each one above, and ns:<namespace> for each namespace RPC_NAMES has
export const CAPS = [...Object.keys(CAP_SINCE), ...new Set(Object.keys(RPC_NAMES).map(m => `ns:${m.split('.')[0]}`))]

export const hasCap = (v: Pick<View, 'api' | 'caps'> | null | undefined, cap: string) => (v?.caps ? v.caps.includes(cap) : (v?.api ?? 0) >= (CAP_SINCE[cap] ?? Infinity))

// F268: the small part of the UI kit (widgetUi.ts) the window needs before it draws one
// what a button may ask Laki to do (the app asks you first, showing what): a new workspace whose agent starts on a
// prompt, a prompt to the workspace's agent or to Laki AI, a command in a new terminal, a page in a Laki browser tab
export const DO = ['new', 'send', 'ai', 'terminal', 'browse'] as const
// #30: the modes a do new may ask for: never bypassPermissions (nor a profile or agent that never asks: neverAsks)
export const DO_PERMS = ['auto', 'acceptEdits', 'plan'] as const
// a Laki command a button asks for (the app shows it and asks first): its words filled in
export type UiDo = { do: (typeof DO)[number]; prompt?: string; command?: string; url?: string; agent?: string; project?: string; model?: string; effort?: string; perm?: string; fast?: boolean }

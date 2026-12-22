// C29: after claude's or codex's default account changed, the open chats still on the one before (pure): asked by the
// window (its toast's count) and the daemon (accountMove). Not one on an SSH host (that machine's sign-in), nor one whose
// account was picked: for the tab (Restart on another account: accountOwn) or by its profile
import { type AccountAgent, HOME_ACCOUNT, type Preset, type Tab, type Workspace } from './types.ts'

export const accountStays = <T extends Pick<Tab, 'workspace' | 'preset' | 'profile' | 'account' | 'accountOwn'>>(o: { tabs: T[]; workspaces: Pick<Workspace, 'id' | 'host' | 'archived'>[]; presets: Pick<Preset, 'name' | 'account'>[] }, agent: AccountAgent, was: string): T[] =>
  o.tabs.filter(t => {
    if (t.preset !== agent || t.accountOwn || (t.account ?? HOME_ACCOUNT) !== was) return false
    if (o.presets.find(p => p.name === t.profile)?.account) return false
    const w = o.workspaces.find(w => w.id === t.workspace)
    return !!w && !w.host && !w.archived
  })

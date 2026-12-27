// F87: who holds a workspace's $PORT as its dev server would start (daemon/portBusy.ts), and that in words: the window's
// notice, laki run, Laki AI's tool
export type PortBusy = { port: number; pid: number; cmd: string; next: number /* free in Laki and on this Mac */; ws?: string; wsName?: string; tab?: string /* the Laki tab it runs in, by name */ }
export const busySays = (b: PortBusy) => `:${b.port} is held by ${b.cmd} (pid ${b.pid})${b.ws ? `, in ${b.wsName ?? b.ws} › ${b.tab ?? 'a tab'}` : ', not started by Laki'}`

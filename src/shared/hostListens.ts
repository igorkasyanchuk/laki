// F42: the ports an SSH host's agents listen on, from one answer of the host (daemon/hosts.ts hostPortsScan): "T <tab>
// <pid>" lines (each agent tab's shell, its pid file there: exec keeps that pid for the agent), "---", ps's "<pid>
// <ppid>" lines, "---", then ss -ltnp's lines or lsof -Fpn's. A listener counts for a tab only when its pid is under the
// tab's pid: a stranger's server on that host never shows. Pure: test/host-keep.test.ts
export function hostListens(text: string): Map<string, number[]> {
  const [tabsPart = '', psPart = '', lsPart = ''] = text.split(/^---$/m)
  const roots = new Map<number, string>()
  for (const m of tabsPart.matchAll(/^T (\S+) (\d+)$/gm)) roots.set(Number(m[2]), m[1])
  const kids = new Map<number, number[]>()
  for (const m of psPart.matchAll(/^\s*(\d+)\s+(\d+)\s*$/gm)) (kids.get(Number(m[2])) ?? (kids.set(Number(m[2]), []), kids.get(Number(m[2]))!)).push(Number(m[1]))
  const tabOf = new Map<number, string>()
  const walk = (pid: number, tab: string) => {
    if (tabOf.has(pid)) return
    tabOf.set(pid, tab)
    for (const k of kids.get(pid) ?? []) walk(k, tab)
  }
  for (const [pid, tab] of roots) walk(pid, tab)
  const out = new Map<string, number[]>()
  const add = (pid: number, port: number) => {
    const tab = tabOf.get(pid)
    if (!tab || !(port > 0 && port < 65536)) return
    const l = out.get(tab) ?? []
    if (!l.includes(port)) out.set(tab, [...l, port].sort((a, b) => a - b))
  }
  let pid = 0
  for (const l of lsPart.split('\n')) {
    const ss = /^\s*LISTEN\s+\d+\s+\d+\s+(\S+):(\d+)\s+\S+\s+(.*)$/.exec(l) // ss: its local address's port, users:(("node",pid=42,fd=3))
    if (ss) for (const p of ss[3].matchAll(/pid=(\d+)/g)) add(Number(p[1]), Number(ss[2]))
    else if (l[0] === 'p') pid = Number(l.slice(1)) // lsof -F: a process, then its names
    else if (l[0] === 'n') add(pid, Number(l.slice(l.lastIndexOf(':') + 1)))
  }
  return out
}

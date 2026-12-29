// F280: git's words for a lock file in its way ("Unable to create '<path>': File exists"): the path, else undefined
export const lockIn = (said: string) => /Unable to create '([^'\n]+\.lock)': File exists/.exec(said)?.[1]
export type GitLock = { path: string; at: number /* made, ms */; stale: boolean; holder?: { pid: number; cmd: string } }

// R364: no copy of the data was made before this version first ran (daemon/beforeUpdate.ts): Go back brings the app only
export type BeforeMissed = { from: string; by: string; why: 'room' | 'error' | 'late'; free?: number; message?: string; said?: true }
export const missedSays = (m: BeforeMissed) =>
  m.why === 'room' ? `The disk had ${((m.free ?? 0) / 1024 ** 3).toFixed(1)} GB free as ${m.by} started` : m.why === 'late' ? `There was too much to copy as ${m.by} started, and later it failed${m.message ? `: ${m.message}` : ''}` : `Copying it failed${m.message ? `: ${m.message}` : ''}`

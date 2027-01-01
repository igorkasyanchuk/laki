**A folder that doesn't answer** (R363, `folderFacts.ts`): the view's facts of a project (its `.laki.json` and prompts, gone, bare, submodules, GitHub, picture,
repo memory) are read on the thread only from the disk Laki's own data is on. Another disk's folder is asked first with `fs/promises` (`foldersLook` after each view and before each
RPC, once older than `FRESH`): the files answered within a second are read, else `Project.slow` is set, the last facts stand, the next ask is 30 s on, and `run` (toolStop.ts) refuses a
git, a gh or a check there. One ask a folder, two at once and two hung at most (each holds a libuv thread): while two hang, the other far ones are taken for silent too, asked again as one is back. Never there yet (a share not mounted): far. Laki's own write of a fact: `factsOld`. `wsNew` and `projectTrust` use `folderNow`: as it is now, or an error. In the rig: `LAKI_TEST_FAR`,
`<data>/test-slow-folder`.

**A folder that doesn't answer** (R363, `folderFacts.ts`): the view's facts of a project (its `.laki.json` and prompts, gone, bare, submodules, GitHub, picture,
repo memory) are read on the thread only from the disk Laki's own data is on. Another disk's folder is asked first with `fs/promises` (`foldersLook` after each view and before each
RPC, once older than `FRESH`): the files answered within a second are read, else `Project.slow` is set, the last facts stand, the next ask is 30 s on, and `exec` refuses a
git there. One ask a folder and two hung at most (each holds a libuv thread). `wsNew` and `projectTrust` use `folderNow`: as it is now, or an error. In the rig: `LAKI_TEST_FAR`,
`<data>/test-slow-folder`.

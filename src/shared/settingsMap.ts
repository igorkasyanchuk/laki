// Settings' map: its sections (the nav) and each setting's title as the page writes it (Find a setting); the app's
// Settings page and Laki AI's laki_settings_find (where a setting is, a link that opens it lit) read it
import type { IconName } from './icons.ts'
import { KEYS } from './keys.ts'
import { SECTIONS } from './settingsSections.ts'

export { SECTIONS }

// Find a setting (the nav's search box): each setting's title as the page writes it, its section, words it goes by.
// A result opens the section and shows the first label, row or heading starting with the title. Add new settings here.
export const FIND: [string, string, string?][] = [
  ['general', 'New workspaces start', 'default agent profile preset'],
  ['usage', 'Count every agent chat on this Mac', 'usage cost tokens outside laki terminal machine scan all chats claude codex grok opencode antigravity transcripts'],
  ['general', 'Back up every week', 'backup weekly automatic folder restore copies'],
  ['voice', "Your project's words", 'vocabulary names transcript speech dictation terms'],
  ['git', 'Branch prefix', 'git worktree'],
  ['git', 'Sync the base branch', 'fetch pull origin main master up to date latest fast-forward worktree'],
  ['notifications', 'macOS notifications', 'notify waiting done limit mute'],
  ['notifications', 'Sound', 'notification'],
  ['notifications', 'Stop a turn at its cap', 'spend cap limit interrupt cut running turn hard stop finish'],
  ['notifications', 'Spend cap for 10 minutes', 'global cap burn limit spend money 10 ten minutes all agents stopped paused stop pause new turns interrupted why'],
  ['notifications', 'Daily spend cap', 'global cap limit a day today spend money all agents stopped paused'],
  ['notifications', 'Spend cap for a workspace with none', 'default cap limit spend money workspace agents stopped paused'],
  ['notifications', 'Daily summary of bots', 'digest every day evening message telegram slack bots did failed waits'],
  ['notifications', 'Reviews for you', 'reviews pull requests PRs review requested asked of me needs you sidebar github hide turn off'],
  ['notifications', 'Count reviews asked of you', 'reviews pull requests PRs dock icon menu bar number badge'],
  ['notifications', 'Bounce the Dock icon', 'dock bounce jump attention waiting notification'],
  ['notifications', 'Quiet', 'do not disturb dnd focus silence mute notifications pause snooze summary until 9'],
  ['notifications', 'An agent waits for you', 'waiting permission question notify macos phone push table'],
  ['notifications', 'Wait for background work', 'background task shell subagent hold done later finished notify'],
  ['general', 'Outbound proxy', 'proxy http https corporate firewall HTTPS_PROXY network requests update check'],
  ['notifications', 'A turn finished', 'done end notify macos phone push table'],
  ['notifications', 'CI keeps failing', 'checks failing red ci notify macos'],
  ['notifications', 'A plan limit is hit', 'usage limit reached notify macos'],
  ['notifications', "Glow the window's edge when an agent waits", 'edge glow border pulse waiting attention another tab'],
  ['presets', 'Send at once if the agent supports it', 'steer running turn queue message while it works delivered follow up claude codex'],
  ['presets', 'Nudge an agent that stops with open to-dos', 'todo to-do list plan unfinished stopped early continue finish follow-up auto'],
  ['general', 'Continue after an API error by itself', 'retry overloaded 500 connection dropped auto resume failed'],
  ['notifications', 'An agent loops', 'loop looping stuck failing same command error again repeat nudge notify macos phone push'],
  ['notifications', 'Hold a finished turn', 'risk hold stop phrases words drop table rm -rf force push keep undo turn before done dangerous line'],
  ['notifications', 'A turn runs longer than', 'tell me when long stuck loop hours hung alert notification time'],
  ['presets', 'MCP servers', 'mcp server tools import claude codex opencode antigravity config every project global'],
  ['presets', "Only Laki's MCP servers", 'mcp strict config claude only laki servers'],
  ['notifications', 'A workspace costs over', 'cost spend money dollars expensive budget warning yellow red price burn loop subagents'],
  ['notifications', 'A plan limit is', 'plan limit nearly used usage 5-hour weekly session quota notify 90% threshold claude codex'],
  ['webhook', 'Phone pushes', 'notifications webhook phone push ntfy slack json notify waiting done'],
  ['telegram', 'Telegram', 'telegram bot botfather phone push notify chat messenger answer tap pair'],
  ['telegram', '1 · Make a bot', 'telegram bot botfather newbot token paste connect remove'],
  ['telegram', '2 · Pair your phone', 'telegram pair pairing code qr start unpair send test chat'],
  ['telegram', '3 · What Telegram may do', 'telegram level notify answer control access on off topic topics thread per workspace forum'],
  ['telegram', 'What it sends', 'telegram waiting done finished silent titles only'],
  ['telegram', 'How it works', 'telegram long poll no port tunnel sleep stale reply message agent photo file receipt commands status screen diff quiet new'],
  ['telegram', 'What Telegram did', 'telegram log activity audit history done refused'],
  ['telegram', 'Security', 'telegram token keychain safe security pairing code who unpair lost phone revoke'],
  ['notes', 'Release notes', "what's new changelog version changes added recently"],
  ['ai', 'Turn on Laki AI', 'assistant orchestrate llm chat openrouter'],
  ['ai', 'Runs with', 'backend openrouter claude -p codex exec grok antigravity agy opencode profile model'],
  ['ai', 'Backends', 'backends ready signed in not installed who pays plan tokens telegram used by bots test acp grok antigravity opencode'],
  ['ai', 'OpenRouter API key', 'token secret ai'],
  ['ai', 'Spending', 'cost usage tokens ai today month'],
  ['ai', 'Important alerts on its own', 'laki alert card screen notify important minor news when asked'],
  ['ai', 'Guess my next prompt', 'suggest suggestion next prompt ghost autocomplete reader tab'],
  ['ai', "Laki's skill", 'tools prs notes memory shells actions templates ask options remove'],
  ['ai', 'Show costs ($)', 'hide cost money dollars price spend'],
  ['ai', 'Your instructions', 'custom context system prompt my own rules'],
  ['ai', 'Keep pasted images (days)', 'images screenshots files attached storage retention delete older clean thumbnails 30'],
  ['webhook', 'Send test', 'webhook phone push'],
  ['webhook', 'Answer from the phone', 'buttons reply tap ntfy choices menu permission allow'],
  ['webhook', "When I'm at the Mac", 'hold pushes desk away idle locked present quiet phone silent at the mac push anyway'],
  ['appearance', 'Follow the system', 'theme auto light dark mode macos system appearance match switch sunset'],
  ['layout', 'Design', 'layout frame window cards sections tiles inset soft frosted glass macos mac floating translucent rounded corners padding gaps style variation'],
  ['layout', 'Menus', 'menus context right click native macos system menu look voiceover workspace tab'],
  ['layout', 'Group counts', 'group count number workspaces sessions sidebar hide show after name custom css'],
  ['layout', 'Empty projects', 'hide projects without workspaces empty archived pinned sidebar short list'],
  ['layout', 'Fold long projects', 'show more less many workspaces long list sidebar short fold collapse rows'],
  ['layout', 'Simple row', 'sidebar row simple minimal name one chip next step fewer marks clean hover'],
  ['layout', 'Sidebar rows', 'marks row sidebar show hide next step chip merge archive pr github icon author avatar approved approval check double eyes commented review conflicts failing checks ci overlaps radar plan diff size lines'],
  ['layout', 'Your picture on your PRs', 'avatar picture photo own mine pr github sidebar'],
  ['layout', 'Project names', 'sidebar project heads font case spacing size weight color accent easier to see'],
  ['layout', 'Status bar', 'bottom bar footer hide show status'],
  ['layout', 'Memory warning', 'memory pressure ram load overloaded slow pill status bar sleep agents warning'],
  ['layout', 'Video button', 'youtube watch video hide'],
  ['layout', 'Meme button', 'fun meme reddit smiley break joke'],
  ['layout', 'Timer button', 'timer countdown stopwatch hide'],
  ['layout', 'Turn timers', 'elapsed time'],
  ['needs', 'Needs you list', 'inbox waiting done answer seen review attention sidebar top'],
  ['needs', 'Older finishes go under Earlier', 'stale old done finished earlier fold dim minutes seen all bubbles'],
  ['usage', 'Ask Claude Code for its plan limits', 'usage ring 5-hour weekly api.anthropic.com'],
  ['usage', 'Ask Codex for its plan limits', 'usage ring 5-hour weekly chatgpt.com'],
  ['usage', "Ask grok.com for Grok's plan limits", 'usage ring weekly grok.com supergrok'],
  ['usage', "Ask agy for Antigravity's plan limits", 'usage ring 5-hour weekly agy gemini quota'],
  ['layout', 'Reader view', 'reader chat conversation transcript terminal read phone messages'],
  ['layout', 'Times in the Reader', 'time timestamp when sent duration how long took cost turn message reader chat'],
  ['layout', 'Tool calls in the Reader', 'fold finished turns worked hide tool calls steps bash read search successful failed final answer only chat reader quiet'],
  ['layout', 'Scroll to latest when sending', 'reader scroll bottom jump yank keep position reading send'],
  ['keys', 'Send with', 'enter cmd command return send message newline chat composer reader ai'],
  ['layout', 'MCP Apps in the Reader', 'mcp app apps ui resource server tool reader interactive'],
  ['layout', 'One next step', 'next step menu what now answer merge ship archive fix ci ⌘g'],
  ['layout', "The agent's plan, live", 'plan todo to-do list steps progress tasks approve plan mode checklist'],
  ['layout', 'Context meter', 'context window full tokens compact fill bar line ring status 200k 1m'],
  ['general', 'Keep Claude Code chats', 'transcripts history sessions cleanupPeriodDays 30 days deleted old chats resume keep claude'],
  ['usage', "Read Claude's status line", 'statusline status line context window plan limits usage rate 5-hour weekly claude code numbers'],
  ['usage', 'Tokens and cost', 'tokens cost price dollars spend usage today api estimate money'],
  ['general', 'Environment', 'env variables'],
  ['general', 'Move to another Mac', 'export import backup file'],
  ['appearance', 'Interface font', 'ui type'],
  ['appearance', 'Text size', 'interface tab tabs tab bar font size bigger smaller larger readable menus dropdowns status bar tooltips side panel ui'],
  ['layout', 'Text size', 'sidebar rows workspaces font size bigger smaller larger readable'],
  ['appearance', 'Accent color', 'colour highlight'],
  ['appearance', 'Corners', 'radius rounded square'],
  ['appearance', 'Time', '12-hour 24-hour clock am pm hour format time format'],
  ['appearance', 'Pages size', 'zoom text font size small bigger larger readable page settings help scheduled tasks workflows specs brainstorms'],
  ['appearance', 'Tabs', 'tab bar position location top bottom left right vertical'],
  ['appearance', 'Side panel', 'side panel position right bottom under terminal portrait monitor vertical auto changes files review preview'],
  ['appearance', 'Density', 'compact roomy regular spacing space padding dense tight loose bigger smaller rows height'],
  ['appearance', 'Pointing hand over buttons', 'cursor pointer hand arrow mouse buttons links'],
  ['appearance', 'Customize toolbar', 'toolbar buttons tab bar hide show order reorder customize ship timer preview editor share'],
  ['appearance', 'Motion', 'motion animations animation movement reduce high low none off effects transitions breathe'],
  ['appearance', 'Empty page background', 'backdrop background stars stardust dots net grid fireflies particles constellation effect empty page welcome new workspace hover animated'],
  ['appearance', 'Change colors', 'color blind colorblind deuteranopia protanopia red green blue orange diff added removed accessibility palette'],
  ['appearance', 'Diff style', 'diff changes added removed lines green red colors filled quiet tint bar review'],
  ['appearance', 'Vertical text', 'sideways rotated direction text up down bottom top reverse board columns strip lanes writing'],
  ['appearance', 'High contrast mode', 'contrast accessibility readable legible stronger muted lines text hard to see'],
  ['appearance', 'Icons', 'icon pack set library tabler lucide laki line width stroke thickness thin bold size bigger smaller'],
  ['layout', 'Finished turns as rows', 'needs you finished done turn row compact card seen changes'],
  ['presets', 'What agents call', 'api calls tools mcp cli refused errors failing agent usage stats laki command'],
  ['layout', 'Swipe on rows', 'swipe trackpad two fingers gesture sideways snooze archive seen row card'],
  ['layout', 'Project badges', 'badge letters initials logo favicon picture avatar project icon color off plain mark'],
  ['layout', 'Sidebar', 'project names font case letter spacing size weight rows text'],
  ['layout', 'Rail', 'layout rail list slack kinds projects board schedule terminals browsers settings icons labels icons only'],
  ['layout', 'Terminals', 'rail terminal shells button show hide list'],
  ['layout', 'Browsers', 'rail browser web button show hide list'],
  ['layout', 'Sidebar', 'status guide line divider indent row height space spacing gap between rows projects project row height font size bigger dotted dashed text size icon size avatar github style compact extended cards'],
  ['layout', 'Button labels', 'sidebar schedule scheduled board settings video timer words buttons and bars'],
  ['layout', 'Glass', 'transparent see-through blur vibrancy'],
  ['layout', 'Translucent sidebar', 'material vibrancy macos native card blur desktop see-through'],
  ['layout', 'Sidebar see-through', 'transparent translucent sidebar rail blur vibrancy desktop'],
  ['layout', 'Background image', 'wallpaper picture photo backdrop dim blur'],
  ['layout', 'Strength', 'glass clear regular tinted liquid frosted opacity how much color menus capsules macos 26'],
  ['layout', 'Glow', 'glass colors'],
  ['layout', 'Grain', 'glass noise texture frosted film'],
  ['layout', 'Light under the pointer', 'glow hover mouse follow spotlight sidebar capsules'],
  ['layout', 'Refraction', 'lens bend edge glass menus toasts liquid'],
  ['voice', "Speak Laki AI's answers", 'read aloud speech say out loud tts spoken answer talk key'],
  ['voice', 'Speak asks', 'read aloud out loud speech say tts spoken ask waiting agent needs you voice'],
  ['voice', 'Only on headphones', 'airpods earbuds headset out loud speak speakers private'],
  ['voice', 'Speak when done', 'read aloud out loud speech say tts spoken done finished turn agent voice'],
  ['appearance', 'Terminals use', 'theme themes colors palette dark light'],
  ['appearance', 'Favorites', 'theme star starred favorite'],
  ['general', 'Storage', 'storage folder files artifacts LAKI_STORAGE_FOLDER keep deleted workspaces trash undo days'],
  ['general', 'Open HTML and Markdown artifacts', 'artifacts viewer html markdown md browser embed inline modal open in laki default browser'],
  ['extras', "The island's screen", 'notch island screen display external main monitor pointer built-in'],
  ['extras', 'Finished ones stand out', 'floating bubbles done finished green pulse attention'],
  ['extras', 'Hide bubbles and cards from screen recording', 'content protection screen share recording screenshot private hide floating bubbles cards'],
  ['presets', 'Tell it about Laki', 'note system prompt skill rename pr storage'],
  ['presets', 'Send into the running turn', 'steer mid turn queue message while it works interrupt follow up'],
  ['terminal', 'Screen reader', 'voiceover accessibility a11y blind read aloud terminal text nvda orca'],
  ['terminal', 'Shell', 'fish bash zsh nushell nu login default program path'],
  ['terminal', 'Font', 'monospace family'],
  ['terminal', 'Font size', 'zoom bigger smaller text tab tabs terminal'],
  ['terminal', 'Line height', ''],
  ['terminal', 'Letter spacing', ''],
  ['terminal', 'Weight', 'font weight bold light'],
  ['terminal', 'Minimum contrast', 'readable'],
  ['terminal', 'Style', 'cursor style block bar underline'],
  ['terminal', 'Padding', 'tiny minimal roomy space around margin inner edge'],
  ['terminal', 'Scroll speed', 'wheel trackpad faster slow scrolling'],
  ['terminal', 'Keep the command in view', 'sticky command header top scroll output shell prompt'],
  ['terminal', 'Smooth scrolling', 'glide animate animation smooth scroll wheel page up down motion'],
  ['terminal', 'Blink', 'blinking cursor'],
  ['terminal', 'Copy selected text', 'clipboard selection'],
  ['terminal', 'Predict typing on SSH tabs', 'predict typing ssh host slow link latency echo lag mosh local echo'],
  ['terminal', 'Programs may copy to the clipboard', 'osc 52 osc52 clipboard copy vim tmux ssh neovim remote yank'],
  ['terminal', 'Recent pictures on a terminal', 'image screenshot paste drop chips thumbnail picture reveal finder'],
  ['terminal', 'A file path clicked', 'file link open editor preview line'],
  ['terminal', 'A localhost link clicked', 'url address dev server browser open in laki'],
  ['terminal', 'Mac editing keys', '⌘← ⌘→ ⌥← ⌥→ ⌘⌫ cmd option arrow keys line start end word caret cursor home natural text editing iterm'],
  ['terminal', 'Inset panes', 'cards margins rounded nested panels gap'],
  ['terminal', 'Dim other panes', 'split focus fade'],
  ['extras', "Tint with the workspace's color", 'workspace color glass tint capsule tab bar selected tab'],
  ['terminal', 'Focus the pane under the mouse', 'split hover caret cursor follows'],
  ['terminal', 'New tabs open as a split', 'pane panel nested inside tab beside'],
  ['open', 'Default', 'editor cursor vs code zed windsurf antigravity sublime jetbrains xcode open in'],
  ['open', 'Custom command', 'editor'],
  ['extras', 'Custom CSS', 'css style styles stylesheet own rules customize anything font size spacing colors'],
  ['open', 'Per project', 'editor xcode project own each per project ⌘e'],
  ['presets', 'Agents & profiles', 'claude codex gemini args flags env model effort permission mode fast presets'],
  ['presets', 'Sandbox', "agent's sandbox writes only worktree isolate protect mac workspace-write network"],
  ['security', "What's open", 'open exposed reach outside remote access devices telegram clients shared tabs tunnels profiles never asks revoke stop close unused bound'],
  ['security', 'Load web pictures in answers', 'image picture remote tracking pixel leak exfiltration click always reader bot chat'],
  ['security', 'Trusted clients', 'client token app mcp script scopes rotate revoke log refused grok bot outside'],
  ['security', 'Terminals', 'terminal tty allowed allow revoke laki command shell outside'],
  ['presets', 'Network', "sandbox network hosts domains allow list allowedDomains registry offline internet"],
  ['presets', 'Wrapper sandbox (macOS)', 'sandbox-exec wrap seatbelt opencode gemini grok keys ssh aws keychain write read deny'],
  ['presets', 'Warn about a pasted secret', 'paste token key password prompt box warn pass as a secret file mask leak'],
  ['presets', 'A dot on Settings when an agent update is out', 'agent cli version update newer out dot badge rail settings claude codex npm'],
  ['presets', 'Show thinking', 'claude thinking thought summary reader reasoning silent stuck'],
  ['presets', 'Compact in the background', 'codex compaction context full chat summary async stop turn'],
  ['presets', 'Max subagents at once', 'subagents limit parallel concurrent threads claude codex task agents'],
  ['presets', "Keep a new task's prompt off the command line", 'prompt argument argv ps process list command line privacy typed first message'],
  ['presets', 'Hide secret-looking variables from agents', 'env environment variables token secret api key password npm github aws hide keep pass let through'],
  ['presets', 'Accounts', 'sign in login switch account claude max codex plan another second CLAUDE_CONFIG_DIR CODEX_HOME'],
  ['pr', 'Check pull requests every', 'pr github scan frequency interval minutes how often'],
  ['pr', 'Check a quiet PR every', 'pr status refresh merged closed sidebar quiet idle how often minutes'],
  ['git', 'Archive workspace when its PR merges', 'merged auto archive clean cleanup'],
  ['git', 'Archive workspaces untouched for', 'idle old stale inactive auto archive cleanup days disk sidebar'],
  ['git', 'Keep ones with an open PR', 'idle archive pull request open'],
  ['pr', 'Tries in a row', 'pr fix ci conflicts limit attempts how many times'],
  ['pr', 'Fix CI', 'pr prompt failing checks auto'],
  ['pr', 'Review', 'pr prompt comments auto'],
  ['pr', 'Fix conflicts', 'pr prompt merge auto'],
  ['templates', 'Prompt templates', 'prompt'],
  ['templates', 'Quick replies on selected text', 'reply selection buttons emoji canned answers sounds good fix this reader terminal'],
  ['memory', 'Global memory', 'rules instructions every project all projects claude md agents memory custom remember always'],
  ['actions', 'Actions', 'run menu prompt command'],
  ['skill', 'Agent skill', 'mcp server laki cli'],
  ['security', 'Agent browser', 'laki browser risky step ask first pay checkout delete send post allow deny always site log'],
  ['skill', 'Share my skills between agents', 'skills share codex claude pi agents folder same skill everywhere'],
  ['skill', 'Extension creator', 'agent skill widgets laki-widget make extension ai'],
  ['skill', 'Orchestrator', 'agent skill laki-orchestrate parallel agents workers fan out coordinate superset'],
  ['widgets', 'Extensions', 'sidebar widgets plugins folder reload fetch schedule delete remove uninstall top bar status bar where place network internet https'],
  ['widgets', 'More folders', 'extensions widgets'],
  ['widgets', 'Keep logs for every extension', 'extensions widgets log logs debug stderr errors'],
  ['terminal', 'Progress on tabs', 'percent estimate completion laki progress LAKI_PROGRESS'],
  ['terminal', 'Show progress', 'percent sidebar tab both'],
  ['terminal', 'Progress in the sidebar', 'percent line bar row'],
  ['ai', 'Chat button', 'floating chat ask laki ai anywhere status bar corner minimize minimized float'],
  ['voice', 'Speech to text', 'voice dictation dictate microphone mic speak talk speech transcribe whisper cloud openrouter engine'],
  ['voice', 'Model', 'voice speech to text transcribe mai whisper parakeet openrouter'],
  ['voice', 'Route by first words', 'voice route address name workspace agent first words pause comma say send to laki ai new task'],
  ['ai', 'Show its work', 'laki ai window open talk key say it command output tab shown result'],
  ['voice', 'Talk key', 'global hotkey talk agent voice mic microphone from any app pill press record send push to talk laki ai screenshot screen it goes to'],
  ['voice', 'Answer asks', 'talk key say yes no allow deny answer permission ask waiting spoken voice pill'],
  ['voice', 'Answer cards', 'talk key card on screen important ask choice number say yes no why voice answer'],
  ['voice', 'Conversation', 'talk key hands-free conversation loop listen read out answer speak again stop bye voice'],
  ['voice', 'Include the selected text', 'talk key selection selected text copy clipboard quote context highlight frontmost app pill'],
  ['voice', 'Writes it down', 'talk key on this mac on device apple speech recognition offline local language locale cloud engine'],
  ['voice', 'Live transcription', 'live words as you talk partial preview stream speech to text on this mac dictation apple recognition'],
  ['voice', 'Hold Fn to talk', 'push to talk fn globe key hold voice dictation'],
  ['voice', 'Test the microphone', 'mic test check input device level playback hear record speech model heard voice dictation'],
  ['voice', 'Limit a recording', 'cloud live cost cap spend dollars per recording utterance limit stop voice'],
  ['voice', 'Stop after silence', 'silence quiet auto stop end recording timeout 30 seconds minute voice dictation'],
  ['voice', 'Lock by double tap', 'double tap fn twice lock hands free keep listening toggle voice dictation'],
  ['voice', 'Keep the last transcripts', 'history earlier transcript again copy send undo recent voice dictation memory'],
  ['voice', 'Send as you stop talking', 'auto send submit enter release let go stop talking voice dictation agent prompt'],
  ['voice', 'Remove filler words', 'um uh er hmm hesitation clean dictation transcript voice'],
  ['voice', 'Your words', 'vocabulary words terms names repo branch library model heard as suggest laki ai fix transcript dictation'],
  ['voice', 'Word fixes', 'vocabulary dictionary words names terms correct correction replace mishearing misheard spelling voice dictation transcript'],
  ['notifications', 'A timer ended', 'timers timer countdown ends alarm sound dialog modal notification'],
  ['git', 'Copy ignored files to new worktrees', 'gitignored env node_modules worktreeinclude untracked copy'],
  ['git', 'Clone dependency folders into new worktrees', 'node_modules venv vendor target pods gradle apfs clonefile reflink fast copy'],
  ['general', 'Terminals outlive the daemon', 'experimental pty host terminal survive crash restart daemon update keep running'],
  ['git', 'Turns kept', 'turn history checkpoint snapshot rewind undo restore files fork try again from here timeline'],
  ['git', 'Keep a spare worktree', 'spare ready instant fast new workspace worktree prepared'],
  ['general', 'Keep worktrees out of Time Machine', 'backup time machine tmutil exclude disk space worktrees'],
  ['general', 'Keep worktrees out of Spotlight', 'spotlight index search mds metadata_never_index worktrees'],
  ['git', 'Refresh PR status in the background', 'background refresh scan status rate limit ssh passphrase github'],
  ['git', 'Delete archived workspaces', 'auto delete archived clean up cleanup days'],
  ['git', 'Folder for worktrees', 'folder directory location path where worktree workspaces disk'],
  ['terminal', 'Close tabs without asking', 'confirm confirmation dialog close tab running process stop ask'],
  ['general', 'Development mode', 'debug logs log events troubleshoot pr checks auto fix'],
  ['general', 'Specs & Brainstorms', 'pages spec specs brainstorm requirements notion ideas prototypes diagrams mind map'],
  ['general', 'Workflows', 'pages workflow flow flows blocks graph automation pipeline runs decisions'],
  ['general', 'Keep the Mac awake while agents work', 'sleep caffeinate power battery idle awake bot workflow routine night'],
  ['general', 'Keep the screen on', 'display monitor sleep lock dim awake caffeinate screensaver'],
  ['git', "Each turn's changes", 'turn undo card reader this turn snapshot edited files review'],
  ['general', 'When everything is done', 'sleep lock shut down shutdown power off overnight night finished all done countdown'],
  ['git', 'Done check', 'verify test lint format review checked before done second opinion'],
  ['git', 'Collision radar', 'overlap conflict collide same lines files worktrees merge base moved'],
  ['general', 'Menu bar click', 'menu bar tray click inbox popover panel asks waiting choices new task'],
  ['general', 'Menu bar icon', 'tray item status bar count waiting needs you hide show'],
  ['general', 'Start Laki at login', 'login startup boot restart reboot launch open automatically menu bar hidden no window scheduled tasks reminders'],
  ['general', 'Show state', 'menu bar tray icon state idle working waiting blocked limit error tooltip'],
  ['general', 'Updates', 'update updates upgrade new version check download release restart latest'],
  ['general', 'Update delay', 'update delay wait days old release skip once later'],
  ['keys', "Laki's keys", 'keys shortcuts keyboard rebind remap bindings hotkeys record reset conflict cmd command'],
  ['keys', 'Show the keys while ⌘ is held', 'hold command overlay badges cheat sheet hints which key'],
  ...KEYS.map((x): [string, string, string] => ['keys', x.label, 'key shortcut rebind']),
  ['general', 'Global hotkey', 'shortcut key focus bring forward show from any app anywhere record'],
  ['general', 'Screenshot to Laki AI', 'global hotkey screenshot region area capture dictation voice mic ask ai menu bar tray'],
  ['general', 'Confirm risky actions with Touch ID', 'touch id fingerprint biometric confirm risky remote access pair device telegram chat control bypass permissions webhook secret reset interface'],
  ['general', 'Allow the newest ask from any app', 'global hotkey allow yes approve permission ask waiting agent from any app answer'],
  ['general', 'Deny the newest ask from any app', 'global hotkey deny no reject permission ask waiting agent from any app answer'],
  ['general', 'Quick bar', 'global hotkey new task quick prompt spotlight launcher option space send agent ai from any app'],
  ['general', 'Inbox from any app', 'global hotkey menu bar needs you answer keys panel'],
  ['general', 'Show and tell', 'global hotkey screenshot voice dictation mic say picture area annotate draw agent new task from any app'],
  ['general', 'Developer', 'command line tool cli laki install path terminal reference skill'],
  ['general', 'Pick an element', 'picker inspect element hotkey shortcut key development dev mode selector screenshot'],
  ['general', 'Bird view', 'pages overview all sessions screens preview eye running'],
  ['general', 'Calendar', 'pages reminders follow-ups week month scheduled tasks dates'],
  ['general', 'Labs: everything beyond the core', 'pages labs simple fewer notes to-dos specs workflows desk calendar terminal browser video meme timer all at once'],
  ['general', 'My Desk', 'pages desk dashboard overview widgets extensions tiles resize build'],
  ['general', 'Notes', 'pages notes notebook notion editor write pages memo colors search'],
  ['general', 'To-dos', 'pages todo todos to do checklist tasks list slack notion check off rail'],
  ['pr', 'Review tab', 'full review diff changes files viewed comments pending post github pr tab code review pin expand context description'],
  ['general', 'Cloud workspaces (GitHub Codespaces)', 'cloud codespace codespaces github remote machine vm devcontainer price cost scope'],
  ['layout', 'Back and forward', 'rail history back forward previous next pages navigation'],
  ['ai', "Laki AI's glow", 'ai glow animation computer use screen reading looking peek effect gradient'],
  ['voice', 'Speech to text', 'voice dictation dictate speech to text cloud hold fn mic talk whisper engine'],
  ['extras', 'Dock icon', 'app icon dock logo picture dawn terminal glacier bubbles neon'],
  ['extras', 'Floating bubbles', 'floater drop bubble overlay glow gradient arc still style while working recent sessions idle how many icons card hover new session plus menu stack actions microphone voice say it dictation record screenshot area screen where edge notch island pill menu bar reply'],
  ['general', 'Creation log', 'new workspace create logs what ran command development'],
  ['general', 'Setup & teardown', 'setup teardown script logs output deleted workspaces development'],
  ['general', 'Reset the interface', 'reset ui layout default defaults factory theme rail settings experimental extensions off get started onboarding widths sidebar panels broken localstorage development'],
  ['widgets', 'Fetch only', 'working hours night weekends sync schedule when'],
  ['tunnels', 'Webhooks', 'webhook webhooks inbound post github linear signature secret hmac trigger workflow event issue label'],
  ['tunnels', 'Expose to the internet', 'webhook public url tunnel cloudflare tailscale funnel'],
  ['tunnels', 'Tunnels', 'expose world cloudflare cloudflared tunnel trycloudflare permanent named domain hostname dns public link port dev server'],
  ['remote', 'Remote access', 'phone email cloudflare tunnel qr tailscale tailnet ts.net headless server address my domain stable bookmark pin'],
  ['remote', 'Keep the Mac awake', 'sleep caffeinate power battery lid reachable'],
  ['remote', 'Start it', 'locked lock screen away when unlock automatic start stop'],
  ['remote', 'Activity', 'log history audit what was done device sent answered wrong pin paired'],
  ['remote', 'Answer only', 'phone access level read answer asks message agents no typing merge ship archive delete full access device'],
  ['remote', 'Unlock with a passkey', 'face id touch id passkey webauthn lock unlock idle pin instead device'],
  ['remote', 'Send the link to my phone', 'push link phone webhook ntfy web push notification start stop new device'],
  ['simulator', 'Simulators', 'simulator emulator ios android iphone ipad xcode simctl adb idb avd phone device mobile app'],
  ['simulator', 'Emulator window', 'android emulator window headless no-window one instance avd'],
  ['achievements', 'Show achievements', 'trophy trophies badges unlock tour learn gamification'],
  ['resources', 'Memory', 'ram cpu usage processes monitor activity heavy slow'],
  ['resources', 'Disk', 'disk space storage size du node_modules worktrees free tidy clean room gigabytes full'],
  ['layout', 'Sidebar on the right', 'sidebar rail right side left handed mirror flip swap side panel left'],
  ['resources', 'Clear build output of idle workspaces', 'build output derived data xcode ios android next target clean disk space idle worktrees daily'],
  ['resources', 'Warn when the disk has under', 'disk low space free warning notice filling full gigabytes threshold'],
  ['resources', 'Deleted workspaces', 'deleted workspace trash undo restore bring back worktree uncommitted unpushed commits removed'],
  ['resources', 'Artifacts of deleted workspaces', 'kept artifacts deleted workspace removed storage files restore screenshots reports trash'],
  ['resources', 'Sleep idle agents after', 'memory ram free idle suspend hibernate'],
  ['resources', 'Low memory mode', 'ram pressure idle agents sleep cap many 16 gb'],
  ['resources', 'Unload hidden pages over a memory budget', 'browser memory ram free webview discard tabs'],
  // F61: on their pages before Find had them (LISTED_LATE)
  ['general', "Keep a deleted workspace's artifacts", 'artifacts storage kept files deleted removed workspace'],
  ['general', 'New Window', 'page new window tasks labs'],
  ['general', 'Bots', 'bots assistants page labs named helper'],
  ['general', 'Glance', 'glance cards page whats new digest labs'],
  ['general', 'Desktops', 'desktops spaces groups of projects labs'],
  ['general', 'HDR glow (Labs)', 'hdr glow bright xdr screen labs'],
  ['notifications', 'While sharing the screen', 'recording broadcast quiet zoom share record screen automatic'],
  ['notifications', 'Cache went cold', 'prompt cache expired cold cost context big'],
  ['notifications', 'Compact before the cache goes cold', 'prompt cache compact warm context cost automatic'],
  ['git', 'Copy untracked files to new worktrees', 'untracked files copy worktree new'],
  ['layout', "Use the system's title bar", 'title bar linux frame window buttons native'],
  ['layout', "Tint with the project's color", 'project color glass tint'],
  ['layout', 'Hide the rail', 'rail icons strip hide auto hover'],
  ['layout', 'Labels', 'rail icons words under labels'],
  ['layout', 'GitHub pictures', 'avatars github pictures authors'],
  ['extras', 'Show them', 'bubbles floating island agents over other apps show'],
  ['extras', 'Follow active display', 'bubbles screen monitor display follow'],
  ['extras', 'Card on hover', 'bubbles card hover'],
  ['extras', '+ button', 'bubbles plus new workspace button'],
  ['terminal', 'Workspace addresses', 'localhost address url dev server workspace proxy'],
  ['terminal', 'Smooth cursor', 'cursor glide animation smooth'],
  ['remote', 'Offer on my nearby devices', 'handoff iphone ipad nearby continuity remote'],
]

// the settings a search finds (Settings' Find, ⌘K: F61): every word typed in its title, its words or its section's name;
// a card FIND has twice (Layout's Sidebar) once
export type SettingHit = { sec: string; title: string; where: string }
export function settingHits(q: string, sections: readonly { id: string; label: string }[] = SECTIONS): SettingHit[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const hits = FIND.flatMap(([sec, title, more]) => {
    const where = sections.find(x => x.id === sec)?.label
    return where && words.every(w => `${title} ${more ?? ''} ${where}`.toLowerCase().includes(w)) ? [{ sec, title, where }] : []
  })
  return hits.filter((r, i) => hits.findIndex(x => x.sec === r.sec && x.title === r.title) === i)
}

// F62: a project's own cards (SettingsProject.tsx, Settings › <project>): the title as the page writes it, words it goes by
export const PROJECT_FIND: [string, string][] = [
  ['Done check', 'done check test lint verify run after turn ends second opinion reviewer flaky'],
  ['Scripts', 'setup teardown run dev server test lint format deploy script command ticket pr title'],
  ['Env', 'env environment variables'],
  ['Let through', 'env environment variables secret token key password hide allow agents'],
  ['MCP servers', 'mcp server tools import'],
  ['Auto-answer rules', 'allow permission approve ask bash command rule automatically yes'],
  ['Always ask for', 'permission path files protected sensitive ask never automatically'],
  ['MCP tool rules', 'mcp tool deny ask argument permission'],
  ['Worktrees', 'worktree folder where path submodules location'],
  ['Branch prefix', 'git branch name feature'],
  ['Cost warning', 'cost spend money dollars budget limit cap'],
  ['Spend cap for 10 minutes', 'burn global own spend money limit agents stopped paused'],
  ['Kept secrets', 'secret password token key forget'],
]
// the cards a search finds in each project (its name and "project" count as words too, but one of them alone finds the
// project itself, not its cards): the one you're in first (here), then as they are
export function projectHits(q: string, projects: readonly { id: string; name: string }[], here?: string): SettingHit[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  return [...projects].sort((a, b) => +(b.id === here) - +(a.id === here)).flatMap(p =>
    PROJECT_FIND.filter(([title, more]) => {
      const card = `${title} ${more}`.toLowerCase()
      return words.some(w => card.includes(w)) && words.every(w => `${card} ${p.name.toLowerCase()} project settings`.includes(w))
    }).map(([title]) => ({ sec: `project:${p.id}`, title, where: p.name }))
  )
}

// U10: Settings' Basic view (Basic | All, atop its nav): four heads, each some sections' cards by their titles ('*': all
// of that section's), what most people change; All is every section as it is
export const BASIC: { id: string; label: string; icon: IconName; cards: [string, string][] }[] = [
  { id: 'basic:agents', label: 'Agents', icon: 'agent', cards: [['general', 'New workspaces'], ['general', 'Power'], ['presets', '*']] },
  { id: 'basic:notify', label: 'Notifications', icon: 'bell', cards: [['notifications', 'Notifications'], ['needs', 'The list']] },
  { id: 'basic:look', label: 'Look', icon: 'palette', cards: [['appearance', 'Theme'], ['appearance', 'Interface'], ['terminal', 'Text']] },
  { id: 'basic:git', label: 'Git & PRs', icon: 'fork', cards: [['git', 'New worktrees'], ['git', 'In the background'], ['git', 'When a PR merges'], ['pr', 'Checks']] },
]
// U115: Basic or All as Settings opens: a link's setting (linked) shows in All, that visit only; saved: what you picked
// (none yet: Basic with no projects)
export type SettingsView = 'basic' | 'all'
export const viewSaved = (saved: SettingsView | null, projects: number): SettingsView => saved ?? (projects ? 'all' : 'basic')
export const viewFor = (saved: SettingsView, linked: boolean): SettingsView => (linked ? 'all' : saved)
// a spot an old link names under a section it left (laki://settings/general?spot=Quiet, a release note's Try): the
// section FIND has it in now; its cards' old titles too
const MOVED_CARDS: Record<string, string> = { 'general|notifications': 'notifications', 'general|timers': 'notifications', 'general|tell me when a turn runs longer than': 'notifications', 'general|plan limit nearly used': 'notifications' }
// U114: titles Find had that no setting is called: the name it has now, for an old link's spot, and never "new"
export const OLD_TITLES: Record<string, string> = {
  'Claude Code plan limits': 'Ask Claude Code for its plan limits', 'Codex plan limits': 'Ask Codex for its plan limits', 'Grok plan limits': "Ask grok.com for Grok's plan limits", 'Antigravity plan limits': "Ask agy for Antigravity's plan limits",
  'Font weight': 'Weight', 'Cursor style': 'Style', 'Blinking cursor': 'Blink', 'Mac editing keys: ⌘← ⌘→ ⌥← ⌥→ ⌘⌫': 'Mac editing keys', 'Terminals outlive the daemon (experimental)': 'Terminals outlive the daemon',
}
export const spotTitle = (spot: string) => OLD_TITLES[Object.keys(OLD_TITLES).find(k => k.toLowerCase() === spot.toLowerCase()) ?? ''] ?? spot
// a setting on the page only while another one is on: that one's title (its own parent's, when that one is hidden too)
export const PARENTS: Record<string, string> = {
  'Keep the screen on': 'Keep the Mac awake while agents work', 'Turns kept': "Each turn's changes", 'Keep ones with an open PR': 'Archive workspaces untouched for',
  'Menu bar click': 'Menu bar icon', 'Show state': 'Menu bar icon', 'Pick an element': 'Development mode',
  Strength: 'Glass', Glow: 'Glass', Grain: 'Glass', 'MCP Apps in the Reader': 'Reader view', 'Tool calls in the Reader': 'Reader view', 'Times in the Reader': 'Reader view', 'Scroll to latest when sending': 'Reader view',
  "The island's screen": 'Show them', 'Finished ones stand out': 'Show them', 'Hide bubbles and cards from screen recording': 'Show them',
  'Show progress': 'Progress on tabs', 'Progress in the sidebar': 'Show progress', 'Lock by double tap': 'Hold Fn to talk',
}
export const spotSection = (section: string, spot: string) => {
  if (section.startsWith('project:')) return section // F62: a project's own card (Branch prefix), not Settings'
  const t = spotTitle(spot).toLowerCase()
  if (FIND.some(f => f[0] === section && f[1].toLowerCase() === t)) return section
  return MOVED_CARDS[`${section}|${spot.toLowerCase()}`] ?? FIND.find(f => f[1].toLowerCase() === t)?.[0] ?? section
}
// U117: the setting a message names ("turn them on in Settings › General › Pages"): its section, and its card or title for
// the spot; none when no section is called that (a project's, a bot's, macOS's System Settings)
export function settingsLink(text: string): { section: string; spot?: string } | undefined {
  const at = /(?<!System )Settings › (.+)/.exec(text)?.[1]
  const sec = at && SECTIONS.filter(s => at.startsWith(s.label) && !/^[\p{L}\d]/u.test(at.slice(s.label.length))).sort((a, b) => b.label.length - a.label.length)[0]
  if (!at || !sec) return
  const rest = /^ › (.+)/.exec(at.slice(sec.label.length))?.[1]
  if (!rest) return { section: sec.id }
  const known = FIND.filter(f => f[0] === sec.id && rest.toLowerCase().startsWith(f[1].toLowerCase())).sort((a, b) => b[1].length - a[1].length)[0]?.[1]
  const spot = known ?? rest.split(/ › |[.,;:()"]/)[0].trim()
  return { section: sec.id, ...(spot && { spot }) }
}
// the settings in Basic's cards (Find a setting marks them, laki_settings_find says basic: true)
const BASIC_SET = new Set(['notifications|An agent waits for you', 'notifications|A turn finished', 'notifications|Quiet', 'general|New workspaces start', 'presets|Agents & profiles', 'presets|Accounts', 'presets|Sandbox', 'notifications|macOS notifications', 'notifications|Sound', 'notifications|A plan limit is', 'notifications|A turn runs longer than', 'needs|Needs you list', 'needs|Older finishes go under Earlier', 'appearance|Follow the system', 'appearance|Favorites', 'appearance|Terminals use', 'appearance|Interface font', 'appearance|Text size', 'appearance|Accent color', 'appearance|Pages size', 'terminal|Font', 'terminal|Font size', 'git|Folder for worktrees', 'git|Branch prefix', 'git|Sync the base branch', 'git|Done check', 'git|Collision radar', 'git|Archive workspace when its PR merges', 'pr|Check pull requests every', 'pr|Tries in a row'])
export const isBasic = (f: [string, string, string?]) => BASIC_SET.has(`${f[0]}|${f[1]}`)

// the ? beside a setting that assumes agent know-how (SettingsKit's Says, by its title as the page writes it): what it
// does, when to turn it on, what it costs. Laki AI's laki_settings_find quotes it
export type SettingHelp = { what: string; when: string; cost: string }
export const HELP: Record<string, SettingHelp> = {
  "Reviews for you": {
    what: "A section in Needs you: the open pull requests on GitHub, in your projects' repositories, that ask for your review. Review opens one in a workspace on its branch, Hide this one keeps it away until a new commit. The heading of Needs you counts them.",
    when: "You review a few teammates' pull requests from Laki. With many, leave it off.",
    cost: "One search on GitHub every 5 minutes while a window is open. Off: none, and no section.",
  },
  "Cloud workspaces (GitHub Codespaces)": {
    what: "The new-workspace page's In a codespace: a GitHub Codespace with a machine type, made through your gh (it needs the codespace scope: gh auth refresh -s codespace). Archive stops it, Restore starts it again, Delete deletes it.",
    when: "A task that needs a bigger machine, another OS, or to keep running while your Mac is off.",
    cost: "GitHub bills it by the hour (about $0.09 a core) and its disk by the month. It stops itself after its idle timeout (30 minutes unless changed on GitHub); GitHub deletes a stopped one after 30 days, unpushed work with it.",
  },
  "Specs & Brainstorms": {
    what: "Write a project's requirements like a Notion page (checklists, images, diagrams) and brainstorm with Laki AI (options, a mind map, diagrams, clickable prototypes). Each is a folder outside the repo with a README.md any agent can read. The rail's Specs and a project's Specs tab.",
    when: "Before a bigger task, so the agents start from what you decided instead of a one-line prompt.",
    cost: "Nothing until you use it; a brainstorm's ideas and prototypes are Laki AI calls.",
  },
  "Terminals outlive the daemon": {
    what: "New tabs' terminals run in a small process of their own, so a daemon that crashes or restarts finds agents and shells still running, their screens as they were. Tabs open now move there as they restart.",
    when: "Long agent runs you don't want an update or a crash to cut short.",
    cost: "One more process. Quit Laki Completely and laki stop still end them (laki stop --keep doesn't). Experimental.",
  },
  "Review tab": {
    what: "A Review tab first in the tab bar (⌘1) while a workspace has changes: every file's diff with Viewed boxes, pinned files first, more lines around a change a click away, the PR's description, comments you gather on lines, sent to its agent or posted on the PR as one review.",
    when: "Reviewing an agent's work before you ship or merge it.",
    cost: "A diff stat per workspace now and then, to know when there's something to review.",
  },
  "MCP Apps in the Reader": {
    what: "A Claude Code tool call whose MCP server has an app for it shows that app under the call. Laki asks the server for its page as your Claude config says (yours and this folder's servers; never a repo's .mcp.json).",
    when: "You use MCP servers that ship apps (charts, forms, previews) and read agents in the Reader.",
    cost: "A request to that server per app shown. The app's links, tool calls and messages ask you first.",
  },
  "Turns kept": {
    what: "Every turn that changed files is kept per workspace, for 14 days at most: the dots under an agent's tab (its changes, Rewind files to before it, New workspace from here) and Changes › This turn's picker.",
    when: "You want to go back to how the files were a few turns ago, or try again from there.",
    cost: "A git tree per turn in Laki's own folder (no commits on your branch). 0: only the last one, until the daemon restarts.",
  },
  "Reset the interface": {
    what: "Every setting back to its default (the theme, the rail, the experimental features), every extension off, Get started again, the window's layout as it starts. Projects, workspaces, sessions, profiles, accounts, keys and connections stay.",
    when: "Something in the window looks broken or you want to start the look over.",
    cost: "Your look and layout, gone: you type reset to go on, and nothing undoes it.",
  },
  "Tool calls in the Reader": {
    what: "Fold finished turns: once a turn ends, its steps and words on the way go into one line (Worked 4 min · 38 steps), its answer stays. Show all: every step in its place. Hide successful: a run of steps that all worked folds to one line (a failed one still shows). Final answer only: your messages and its last answer of each turn. A click on the line shows what it holds.",
    when: "Long turns full of reads and searches, when you only want what it did and said.",
    cost: "Nothing: the steps at work now always show.",
  },
  "My Desk": {
    what: "A page of your extensions as tiles you drag and resize: an overview of what's going on (your PRs, links, ones you build there with Laki AI). An extension can be on My Desk and in the sidebar at once.",
    when: "You keep several extensions and want them side by side, bigger than the sidebar's.",
    cost: "Its extensions fetch as they do anyway. Shows the rail's My Desk and its ⌘K item.",
  },
  "Reader view": {
    what: "A Terminal | Reader switch on each Claude Code and Codex tab: Reader shows its chat as a conversation, your messages, its answers as text, its steps folded, a box to write in. Each tab remembers which.",
    when: "Reading long answers, copying text out, or using Laki from a phone (it opens tabs in Reader).",
    cost: "Reading the agent's transcript as it grows.",
  },
  "+ button": {
    what: "A + under the floating bubbles; a click shows New task (the new-workspace page in a window of its own, over the app you're in), Say it, Screenshot area and Whole screen, as the menu bar's.",
    when: "You start tasks from other apps often and want it one click away.",
    cost: "The drop stays on screen even when no agent is at work.",
  },
  "Send as you stop talking": {
    what: "Letting go of Fn, or the mic's stop, sends what you said: a prompt box's message, or an idle agent's prompt in its terminal. A shell, any other field, or an agent asking something just gets the text.",
    when: "You dictate prompts and don't want to press Enter after each.",
    cost: "A misheard prompt goes as it was heard. Esc still drops it before it's sent.",
  },
  "Development mode": {
    what: "Keeps what happens to each workspace (PR checks, what the PR switches sent and why not, its agents' turns and commands) and extension (fetches, actions): ⋯ › Logs, and Logs on an extension in Settings › Extensions.",
    when: "Finding out why a PR switch didn't fire, or debugging an extension.",
    cost: "Log files in Laki's folder, kept small.",
  },
  'Done check': {
    what: "When an agent says it's done and changed files, Laki runs the project's test, lint or format scripts (and, if set, a second agent's review) before telling you. A failure goes back to the agent to fix.",
    when: 'Projects with fast, trustworthy scripts, where a "done" that breaks the build costs you a round trip.',
    cost: "The scripts' time after each turn; a review is one more agent call. Tries stop after 3 failures in a row.",
  },
  'Second opinion': {
    what: "After the Done check's scripts pass, another agent reads the diff and lists real problems. You see its notes; the working agent gets them only when you send them.",
    when: 'Bigger changes, or an agent you trust less, where a second pair of eyes is worth a short wait.',
    cost: 'One agent call per checked turn, on your plan or API key.',
  },
  'Collision radar': {
    what: "Compares every worktree's changed lines with the project's other worktrees and its base, and marks rows whose edits would meet in a merge.",
    when: 'Several agents working in one repo at once, so you hear about a conflict before it happens.',
    cost: 'A git diff per worktree every 15 seconds: noticeable on very big repos. Nothing is fetched.',
  },
  'Fast mode': {
    what: "Starts this profile's agent in its fast mode: Claude Code's fast mode, Codex's fast tier.",
    when: 'Short, interactive work where waiting hurts more than the price.',
    cost: 'A higher price per token. A workspace can turn it off for itself.',
  },
  Sandbox: {
    what: "Starts this profile's agent in its own sandbox: its commands can write only in the worktree and what git commit writes in the repo's git folder (not its hooks or config), not elsewhere on the Mac; in a workspace on the repo itself (not a worktree), git commit runs outside it. Claude Code: its sandbox setting, with Laki's laki command outside it; new websites are asked about. Codex: workspace-write, its network left on (laki, npm, git push).",
    when: 'An agent left alone for a while, or a repo you trust less: a wrong command stays inside the worktree.',
    cost: "Some commands need a yes or fail in it (a global install, a tool that writes in your home folder). Not with Bypass permissions, which turns the sandbox off.",
  },
  Network: {
    what: "What a sandboxed agent's commands may reach: All (the agent's own default), Listed hosts (Claude Code: the project's package registries, GitHub, its model's host, this Mac and the hosts you allowed for the project), or Off (Codex). With the wrapper sandbox, Listed hosts lets the agent reach only this Mac, the rest through Laki's proxy to the same list.",
    when: 'Listed hosts for a repo you trust less: a command can\'t send what it read to a host you never allowed without asking.',
    cost: 'A command that needs another host asks first, or fails; Allow this domain on its card adds it for the project (with the wrapper, at once). A tool that ignores HTTPS_PROXY reaches nothing.',
  },
  'Warn about a pasted secret': {
    what: "A token, key or password in a prompt box (GitHub's, AWS's, Slack's, OpenAI's, Anthropic's, a private key, a JWT, password=…) gets a line under the box: Send as it is, or Pass as a secret, which puts it in a file only you and the agent read and its path in the prompt.",
    when: 'You paste a log or a config with a key in it: the agent works with it without the key going into its chat.',
    cost: 'Checked in the window as you type; nothing is sent to look. ⏎ with the line showing waits for a second ⏎.',
  },
  "Keep a new task's prompt off the command line": {
    what: "Claude Code and Codex get a new chat's first prompt typed in once they're ready, instead of as an argument on their command line, which any program on this Mac can list (ps).",
    when: 'Prompts with something private in them, on a Mac other accounts or tools you run can look at.',
    cost: "The first turn starts a moment later, once the agent's ready. A first-run dialog of the agent's (a folder trust question) waits for you before the prompt goes in.",
  },
  'Hide secret-looking variables from agents': {
    what: "Agents, and the shells they open, don't get the variables Laki was started with whose names look like secrets (…_TOKEN, …_SECRET, …_KEY, AWS's, NPM_TOKEN, GITHUB_TOKEN…), and a screen or a check's output Laki hands an agent shows •••• for their values. Your own shells keep them. An agent's own sign-in key, and what you set in Settings, a project or a profile, still go through.",
    when: 'Laki started from a shell that exports tokens: an agent reading its environment no longer finds them.',
    cost: "A tool an agent runs that needed one fails until you let it through for that profile (What it sees › Allow for this profile, or the profile's Let through) or the project (its settings › Let through). It hides, it doesn't lock: an agent's own commands print what they read, and any program of yours can be looked at with ps.",
  },
  'Permission mode': {
    what: "How freely the agent acts: Ask first (the agent's own prompts), Auto, Accept edits, Plan (read only) or Bypass permissions (never asks).",
    when: 'Ask first while you watch; Accept edits for routine work in a worktree; Bypass only in a sandbox you can throw away.',
    cost: 'Fewer asks means fewer chances to stop a wrong command. Bypass can run anything, outside the worktree too.',
  },
  'Send into the running turn': {
    what: 'A message you send while the agent works goes in at once and it reads it mid-turn, instead of waiting in the queue for the turn to end.',
    when: "You often correct course while it works (\"use the other table\").",
    cost: 'Nothing extra. A message typed mid-turn can arrive between two of its steps, so it may finish a step first.',
  },
  "Each turn's changes": {
    what: "Notes the worktree as each Claude Code or Codex turn starts and ends, then shows what that turn changed, with Review and Undo.",
    when: "On unless your repos are huge: Undo of one turn is the cheapest way back from a bad one.",
    cost: "A git tree of the worktree at each turn's start and end (its own index, the worktree's is untouched).",
  },
  'Guess my next prompt': {
    what: "As a turn ends, Laki AI's model guesses what you'd send next; the Reader's empty box shows it and Tab takes it.",
    when: 'Long back-and-forth sessions where your replies are often "go on", "run the tests", "commit it".',
    cost: "One small Laki AI call per turn (OpenRouter's key, or your Claude Code / Codex plan).",
  },
  "The agent's plan, live": {
    what: "Shows an agent's own to-do list under its tab as it works, ticking off each step, and n/m on its sidebar row.",
    when: 'Long tasks where you want to see how far along it is without reading the chat.',
    cost: "Nothing extra: it reads the agent's own to-do tools.",
  },
  'Keep the Mac awake while agents work': {
    what: "While an agent, a bot or a workflow works, or an agent waits for you, the Mac doesn't go to sleep (the screen still may). It ends with the work.",
    when: 'You leave agents working and walk away, or start long runs before bed.',
    cost: 'Battery, on a laptop off the charger.',
  },
  'Sync the base branch': {
    what: "Fetches the base branch before each new worktree, so it starts from origin's latest instead of your local copy.",
    when: "Your local main is often behind and agents start from old code.",
    cost: 'A git fetch (a few seconds) per new workspace. A failed fetch never stops it.',
  },
  'Copy ignored files to new worktrees': {
    what: 'Copies every file .gitignore leaves out (.env, builds, node_modules) from the repo into each new worktree.',
    when: "New worktrees can't run without your .env or a build; .worktreeinclude is the lighter way for a few files.",
    cost: 'Disk and time: node_modules alone can be gigabytes per worktree.',
  },
  'Copy untracked files to new worktrees': {
    what: "Copies files git doesn't track yet (new, not ignored) into each new worktree.",
    when: "You keep notes or scratch files in the repo that agents should see.",
    cost: 'Time and disk for whatever is lying around untracked.',
  },
  'Merge when green': {
    what: 'A switch per workspace: Laki merges its PR once every check passes, it has no conflicts and it is approved if the repo needs that.',
    when: "Repos with CI you trust, for small changes you've already read.",
    cost: 'Nothing waits for your last look: what CI misses is merged.',
  },
  'Archive workspaces untouched for': {
    what: 'A worktree with no prompt, no agent turn, no commit and nobody looking at it for that long is archived on its own (Undo brings it back). Never one with uncommitted or unpushed work, a running agent, dev server or terminal program, a queued message, a pin or an Important mark.',
    when: 'Old worktrees fill your sidebar and your disk.',
    cost: 'Its worktree folder goes (the branch stays); restoring it makes it again.',
  },
  'Archive workspace when its PR merges': {
    what: "A worktree whose PR merged, with nothing uncommitted or unpushed and no agent running, is archived on its own (Undo brings it back).",
    when: 'You merge many PRs and tidy the sidebar by hand.',
    cost: 'Its worktree folder goes (the branch stays); its storage folder is kept.',
  },
  'Refresh PR status in the background': {
    what: "Asks GitHub about each workspace's PR every minute or so: checks, reviews, conflicts. The PR switches need it.",
    when: 'On, unless you hit GitHub rate limits or work offline.',
    cost: 'gh calls each minute per workspace with a PR.',
  },
  'When everything is done': {
    what: 'Sleeps, locks or shuts down the Mac once every agent, workflow run and scheduled task that was going is done, after a minute you can cancel. Once, then off again.',
    when: 'You start a long batch at the end of the day.',
    cost: "A shutdown closes your other apps too, as macOS's own would.",
  },
}

// Settings' new ones since this Mac last looked (the nav's "new" by a section, a chip on the row): FIND's entries not in
// known (by section and title, kept by the app: laki.settingsKnown). None known yet (a fresh install): none new, all known
export const findKey = (f: [string, string, string?]) => `${f[0]}|${f[1]}`
// settings that were there before Find listed them: never "new"
const LISTED_LATE = new Set([
  'appearance|Text size', 'layout|Text size',
  "general|Keep a deleted workspace's artifacts", 'general|New Window', 'general|Bots',
  'general|Desktops', 'general|HDR glow (Labs)', 'notifications|While sharing the screen',
  'notifications|Cache went cold', 'notifications|Compact before the cache goes cold', 'git|Copy untracked files to new worktrees',
  "layout|Use the system's title bar", "layout|Tint with the project's color", 'layout|Hide the rail',
  'layout|Labels', 'layout|GitHub pictures', 'extras|Show them',
  'extras|Follow active display', 'extras|Card on hover', 'extras|+ button',
  'terminal|Workspace addresses', 'terminal|Smooth cursor', 'remote|Offer on my nearby devices',
])
// U119: rows in another section than before, by title: the section each was known in
const MOVED_FROM: Record<string, string> = {
  'Keep the Mac awake while agents work': 'git', 'Keep the screen on': 'git', 'When everything is done': 'git', 'Terminals outlive the daemon': 'git',
  'Ask Claude Code for its plan limits': 'layout', 'Ask Codex for its plan limits': 'layout', "Ask grok.com for Grok's plan limits": 'layout', "Ask agy for Antigravity's plan limits": 'layout', "Read Claude's status line": 'layout', 'Tokens and cost': 'layout', 'Keep Claude Code chats': 'layout',
}
const wasKey = new Map(Object.entries(OLD_TITLES).map(([was, now]) => [now, was])) // U114: one renamed was known by its old title
const known1 = (known: string[], [sec, title]: [string, string, string?]) => known.some(k => k === `${sec}|${title}` || (([a, t]) => (a === sec || a === MOVED_FROM[title]) && (t === title || t === wasKey.get(title)))(k.split('|')))
export const freshOf = (known: string[] | null) => (known ? FIND.filter(f => !known1(known, f) && !LISTED_LATE.has(findKey(f))) : [])

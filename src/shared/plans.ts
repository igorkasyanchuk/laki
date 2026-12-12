// Specs and brainstorms' words for agents (daemon/plans.ts keeps the folders): what a brainstorm's output looks like,
// the prompts the app's Start and Brainstorm buttons give, MCP's tool descriptions
import { type Plan, PLAN_KINDS, type PlanTemplate } from './types.ts'

// a diagram file (<name>.diagram.json) the app draws (specdrop's format, renderer's diagram.tsx)
export const DIAGRAM_FORMAT = `A diagram file (<name>.diagram.json) is {"kind", "dir"?, "nodes": [{"id", "shape", "label", "sub"?, "tag"?, "accent"?, "fill"?, "in"?, "ref"? (laki://ws/<id>, a PR's URL or "step: <a checklist line>": its state shows), "x"?, "y"?, "w"?, "h"?}], "edges": [{"from", "to", "label"?, "dashed"?, "fromEnd"?, "toEnd"?, "line"?}]}. kind and its shapes: flowchart (terminal, process, decision, io, note), sequence (participant; its edges are the messages, top to bottom in their order, dashed a reply, from and to the same one a call to itself), architecture (service, database, queue, external, zone), state (initial, state, final), er (entity, fields in sub one per line; toEnd/fromEnd one or many), class (class, interface, enum: members in sub one per line, a -- line between fields and methods; toEnd open: inherits, dashed too: implements, diamond or filled at the owner's end: has), swimlane (lane, process, decision, terminal), mindmap (topic: the main idea, branch, idea: a tree from the topic, drawn to both sides), tree (goal, task: a breakdown, top down; tag an estimate or an owner), roadmap (column: Now, Next, Later…; item, milestone), matrix (quadrant, four of them: high impact and low effort first, then high and high, low and low, low and high; item), screenflow (screen, phone, action, note; what's on a screen in sub, one line each), wireframe (a UI mockup: every node with x, y, w, h; frames window, mobile, dialog, card, box; navbar, sidebar, tabs, breadcrumbs, footer; button, input, textarea, select, checkbox, radio, toggle, search; heading, text, image, avatar, list, table (sub: its rows, cells split by |, the first row the header), chart; alert, badge, progressbar, tooltip; note; label is its own text, sub its lines, a leading * the current one, accent a primary button or a checked box). note goes in any kind. in: the id of the lane, zone, column or quadrant a node sits in (always for those kinds' nodes). An edge's ends: fromEnd and toEnd are none, arrow, open, diamond, filled, circle, one or many (unset: none at its start, an arrow at its end; both arrow: two-way); line: step (unset), straight or curve. fill: red, orange, yellow, green, blue, purple or gray. dir: right (unset) or down. Leave out x and y for an automatic layout (not a wireframe); accent on 1-2 nodes at most.`

// a diagram in the spec or brief itself (README.md: laki_plan_edit's): the editor draws a ```diagram block
export const DIAGRAM_IN_DOC = `A drawing in README.md is a fenced \`\`\`diagram block holding the diagram's JSON (the format of a diagram file): the editor draws it, and the user edits it there. One the user already has shows in README.md as a \`\`\`text block (its nodes and edges in words) with an image line under it: leave both exactly as they are to keep it; to change it, replace both with a \`\`\`diagram block of its JSON (laki_plan_read's diagrams has each as it is now), changed.`

// what a brainstorm session leaves in its folder (Laki AI's laki_plan_write, or any agent writing files there)
export const BRAINSTORM_OUTPUT = `Explore the idea, don't build it. Write what you find as files in the brainstorm's folder, never into README.md (the brief, the user's: laki_plan_edit changes it, only when they ask) or spec.json:
- ideas.md: the options, each with what changes for the user, pros, cons and what it takes; no diagrams in it (no \`\`\`mermaid blocks): those are files of their own;
- mind-map.diagram.json: the idea as a mindmap: a topic node for it, a branch for each option, its main points as idea nodes under them;
- when the question is what to do next: priorities.diagram.json (a matrix: every candidate an item in its quadrant) and roadmap.diagram.json (a roadmap: the items under Now, Next, Later);
- <name>.diagram.json for each diagram that helps (a flow, a sequence, an architecture, states, a data model, a breakdown tree, screens, a wireframe): Laki draws and edits them, as in a spec. ${DIAGRAM_FORMAT}
- prototype-<option>.html: one self-contained page per option (inline <style> and <script>, the system's fonts, no requests: the page can't load anything from the web), clickable where the interaction is the idea, with a short note on top: which option, what changes, what it takes; in the product's look (its colors, fonts and real names, not lorem ipsum);
Ask the user when the direction depends on them.`

// how to brainstorm with the user (the laki-specs skill's, Laki AI's brainstorm chats'): the method of obra/superpowers'
// brainstorming skill (Jesse Vincent, MIT; as aitmpl.com's development/brainstorming 2.0 has it), in Laki's words, its
// output a Laki spec or brainstorm instead of a repo's docs/plans file
export const BRAINSTORM_METHOD = `Find out what the user wants and why before anything is built: what you think they want is usually thinner than it feels, and with the why you can make the unsaid choices their way. Everything already in the request (a one-line, fully said task): just do it.
1. Look before you ask. Read what you were given (the brief, its files, the project's code) until you can say how it works today and what the change touches. Never ask what the project already answers.
2. First message. A detailed ask: say it back in your own words in about 200 words (what, for whom, why), what you found, anything that would change it (a constraint, a conflict, a cheaper way), then the one question whose answer changes the most. A thin ask: one open question about the biggest unsettled thing, and why you ask. Not asked to brainstorm: offer in a line to just start instead.
3. One question per message, one sentence, in the user's words, no list of sample answers and no talk of this method. Open questions first; a short menu only when they're stuck; "just guess": propose something concrete. A proposal they can correct, with its reason, often beats a question. Settle early which choices are theirs (platform, libraries, look) and build on what exists; a choice you make is written down as yours, never as agreed. Cover, as it comes up: what it is, why now and what success looks like, goals, non-goals and what would make it a failure even if it works, what they liked or hated elsewhere, what they tried.
4. Show, don't tell: for screens, flows or options that would look different, offer once a mockup (a prototype page, a diagram); declined, stay in words.
5. Approaches, in a message of their own, before writing anything up: think of several, drop the weak ones, give the 2-3 left with what each trades off, lead with your pick and why, and ask which. Only one sensible way: say so and why.
6. Play it back: once a part is clear, say it back in 200-300 words (only what they said is theirs; what you filled in is marked as your proposal), then ask what's wrong or missing.
7. Size it once they've picked: a small change gets a short design in the chat (a line or two a point); a project gets it written into Laki (below). Both say the approaches, the pick and why. It grows: say so. Several independent projects: agree an order, one at a time.
8. Nothing is built until they approve the written design: no code, scaffolding, installs or new projects; reading, exploring and agreed mockups are fine. A throwaway spike they agreed to may be built; keeping it is a new ask. After approval the next step is the plan (a spec's Steps), not code.
Write it into Laki: an idea to explore is a brainstorm (its README.md is the user's brief; your options, prototypes and diagrams are files beside it); a design to build is a spec, written for a capable builder to work from alone: ## Goal (and why), ## Context, ## Decisions (the user's, as they said them; yours marked as yours), ## Approaches (considered, the pick, why), ## Steps as a - [ ] checklist, ## How to verify, ## Not doing. YAGNI: cut what nobody asked for. The user reads, edits and approves it in Laki.`

const where = (p: Pick<Plan, 'path'>) => `${p.path}/README.md`

// the spec's Start: the new-workspace page's prompt (the user picks the agent and can change it)
// the spec page's Copy for a prompt: a line naming its README.md, to paste into any agent's prompt
export const planRef = (p: Pick<Plan, 'kind' | 'path'>) => `${p.kind === 'spec' ? 'Spec' : 'Brainstorm'}: ${where(p)} (read it, and the files beside it: attachments, diagrams)`
export const specPrompt = (p: Plan) =>
  `Implement the spec "${p.title}": ${where(p)}. Read it first, and the files beside it (attachments, diagrams), then do what it says; ask me when it is unclear. As you finish a step of its checklist, tick it there: laki plan edit ${p.project} spec ${p.slug} "- [ ] <the step>" "- [x] <the step>".`

// the brainstorm's button: the first ask in its own chat with Laki AI (the chat's instructions name the brainstorm too)
export const brainstormPrompt = (p: Plan) =>
  `Brainstorm session for "${p.title}": read the brief with laki_plan_read (project ${p.project}, kind brainstorm, slug ${p.slug}), and the project's code where it helps. When the brief leaves something big open, ask me first, one question at a time; once it's clear, write your options into it with laki_plan_write and end with them in a sentence each, and which files you wrote.`

// a spec's or brainstorm's own chat with Laki AI (daemon/ai.ts keeps it in its folder, .chat.json)
export const planChat = (p: { project: string; kind: string; slug: string }) => `plan:${p.project}/${p.kind}/${p.slug}`
export const PLAN_CHAT_IDLE = 12 * 3600_000 // unused this long, a chat ends: what's typed next starts a new one

// the templates that come with Laki (the Specs page's Templates changes them: settings.planTemplates)
export const PLAN_TEMPLATES: PlanTemplate[] = [
  { name: 'Feature', kind: 'spec', text: '## Goal\n\n\n## Context\n\n\n## Steps\n\n- [ ] \n\n## How to verify\n' },
  { name: 'Idea', kind: 'brainstorm', text: "## The idea\n\n\n## Who it's for\n\n\n## Constraints\n\n\n## Questions to explore\n" },
]
// only whole ones: an imported or hand-edited list may hold others
export const planTemplates = (s?: { planTemplates?: PlanTemplate[] }) =>
  Array.isArray(s?.planTemplates) ? s.planTemplates.filter(t => t && typeof t.name === 'string' && typeof t.text === 'string' && PLAN_KINDS.includes(t.kind)) : PLAN_TEMPLATES

// what a click in a spec's or brainstorm's chat asks (the Specs page's chips): [its words, the ask]
export const PLAN_ASKS: Record<Plan['kind'], [string, string][]> = {
  spec: [
    ["What's missing?", 'Read this spec as the one who will build it: what is unclear, missing or contradictory? The questions, most important first; change nothing yet.'],
    ['Tighten it', 'Tighten this spec: the same decisions in fewer words, every step one that can be checked. Change it in place.'],
    ['Break into steps', 'Rewrite its Steps as a - [ ] checklist of small steps a builder does and verifies one at a time, in order. Change it in place.'],
    ['Add a diagram', 'Add the one diagram that explains this spec best (a flow, a sequence, an architecture or a data model) to the spec itself, where it helps most.'],
  ],
  brainstorm: [
    ['More options', 'Three more options, different in kind from the ones so far; add them to ideas.md.'],
    ['Compare them', 'Compare the options in a table (what changes for the user, what it takes, the risk), say which you would pick and why, and put it into ideas.md.'],
    ['What next?', 'From what we have here: what should be done next? Write priorities.diagram.json (a matrix) and roadmap.diagram.json (a roadmap), and tell me the first three steps in a sentence each.'],
    ['Make it a spec', 'Write the option I picked as a new spec in this project (laki_plan_new): Goal, Context, Decisions, Approaches, Steps as a checklist, How to verify, Not doing. Ask me which option when I have not said.'],
  ],
}

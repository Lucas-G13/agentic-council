# Consultants

Consultants are specialists you add to a council yourself: an academic field (behavioral science, epidemiology), an industry (digital health, sports), or one of your own projects. The 19 built-in perspectives are fixed lenses on *how to build*; consultants bring *what is true in a domain*.

Every consultant is a single Markdown file. No registration, no plugin release: drop a file in a consultants folder and the next session sees it. Create them with `/agentic-council:consultant add "<specialty>"`.

## Where consultants live

The engine loads consultants from three folders, in this order. A later folder overrides an earlier one when two files share a `slug`.

| Scope | Folder | Use for |
|-------|--------|---------|
| Bundled | `${CLAUDE_PLUGIN_ROOT}/consultants/` | Examples that ship with the plugin |
| Personal | `~/.claude/council/consultants/` | Your own consultants, every workspace. Survives plugin updates. |
| Project | `$WORKSPACE/.claude/council/consultants/` | Consultants that only make sense inside one repo |

Files whose name starts with `_` (such as `_template.md`) are ignored. So is any file with `disabled: true` in its frontmatter, which is how you switch off a bundled consultant: put a personal copy with the same `slug` and `disabled: true` in `~/.claude/council/consultants/`.

## File format

```markdown
---
name: "Behavioral Scientist"          # display name, used as the roster name
slug: "behavioral-scientist"          # unique id; file name should match
description: "Consultant — habit formation, motivation, choice architecture"
specialty: "Behavioral science"       # one line, shown in the assembly table
kind: academic                        # academic | industry | project | other
seat: on-call                         # member | on-call | off-bench  (see below)
color: "Teal"                         # lens colour, free text
triggers:                             # keywords that make this consultant relevant
  - habit
  - motivation
  - streak
sources:                              # optional: files or URLs to read before answering
  - "~/Developer/MyApp/CLAUDE.md"
model: inherit                        # inherit | sonnet | opus | haiku | fable
---

# Behavioral Scientist — Consultant

(persona body: what they know, how they reason, heuristics, blind spots,
 and the questions they always ask)
```

Required: `name`, `slug`, `description`, `specialty`, `seat`, `triggers`. Everything else is optional.

## Seat types

### `seat: member` — seated consultant

Behaves exactly like a built-in council member:

- Scored in Phase 2.1 with the same algorithm (trigger keywords 0-4 + semantic relevance 0-4). No mandatory bonuses apply, but the theme's anti-redundancy rule does: if a consultant overlaps heavily with a built-in agent for this idea, penalise the less relevant of the two by -2.
- Competes for the same seats and counts against the 7-agent cap.
- Takes part in all three rounds and can be put in a tension pair.
- Gets its own section in `design.md`.

Use this for consultants who should shape the design from the first round, such as a project consultant for the repo you are working in.

### `seat: on-call` — on-call consultant

Does not take a seat and does not count against the cap. Instead:

- In Phase 2.3 the assembly table lists them under **Consultants on call** with a 0-10 relevance score. The user can strike any of them, or promote one to a seat (it then counts against the cap).
- After Round 1, the conductor reads the position summaries and summons the on-call consultants whose specialty would settle a factual or domain question the members raised or got wrong. A summons always names 1-3 specific questions. At most **2** consultations per session (**3** in deep mode). No summons when nothing needs one.
- Each summoned consultant reads the Round 1 position files and writes a short **Consultation Memo** to `$SESSION_DIR/deliberation/consultations/<slug>.md`:
  - Answers to the questions asked, each with confidence (high / medium / low) and evidence
  - Corrections: domain claims in Round 1 positions that are wrong or oversimplified
  - Considerations nobody raised
- The memos are given to every member for Rounds 2 and 3. Consultants do not debate and do not join tension pairs.
- Synthesis adds a `## Consultant Notes` section to `design.md` listing what each memo changed.

Use this for academic and industry experts: they correct and inform, and the members keep ownership of the design.

### `seat: off-bench` — tool consultant

Never scored, seated or summoned. The engine drops these during discovery, the same way it drops `disabled: true` files. They exist to be run by `/consultant` subcommands. Two ship with the plugin: **Consultant Trainer** (`consultant-trainer`), used by `/consultant train <slug>` to exam-test and improve another consultant, and **Council Auditor** (`council-auditor`), used by `/consultant audit` to judge whether members, consultants and process steps earn their cost, and to propose changes to the system.

## How the engine spawns a consultant

Consultants are **not** registered subagent types. The conductor spawns each as `general-purpose`, with the full persona file inlined:

- Roster entry (seated): `{ name, agentType: "general-purpose", model, color, skillContent, persona: <full file body>, consultant: true }`
- On-call entry: `{ name, slug, specialty, triggers, model, persona: <full file body> }`, passed in the workflow `INPUT.consultants` array.

`model: inherit` resolves to the council-agent tier from the routing table, like any member.

If the file lists `sources`, the consultant reads them first. Expand `~` to the user's home directory when building the prompt. A source that cannot be read is skipped with a note in the memo, not treated as an error.

## Modes

| Mode | Seated consultants | On-call consultants |
|------|--------------------|---------------------|
| standard / deep / guided / auto | normal | summoned after Round 1 (deep: max 3) |
| quick | normal (top-3 selection) | not summoned (one round only) |
| meeting | normal | may be summoned once, after Opening Perspectives |
| brainstorm / audit | not used | not used |

## Telemetry

Record consultant usage in `~/.claude/council/registry.json` under a `consultants` key: `{ "<slug>": { "seated": n, "summoned": n, "last_used": "YYYY-MM-DD", "sessions": [...] } }`. `/agentic-council:consultant list` shows these counts.

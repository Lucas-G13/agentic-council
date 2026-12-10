---
description: "Create and manage council consultants — specialists in an academic field, an industry, or one of your projects"
argument-hint: "add \"<specialty>\" [--project] [--seat member|on-call] [--from <path|url>] | list | show <slug> | edit <slug> | train <slug> [focus] | audit [all|members|consultants|engine|sessions|<slug>] | seat <slug> member|on-call | remove <slug>"
---

# /consultant — Build and manage council consultants

Consultants are specialists the council can seat or call in. The full spec — file format, seat types, how the engine uses them — is in `${CLAUDE_PLUGIN_ROOT}/references/consultants.md`. **Read it before doing anything else.**

## Usage

```
/consultant add "sleep science"                    # research the field, draft, confirm, save
/consultant add "Vitals app" --from ~/Developer/Vitals   # project consultant from a repo
/consultant add "sports betting markets" --seat member   # force a seat type
/consultant add "HIPAA" --project                  # save to this workspace only
/consultant list                                   # all consultants, scope, seat, usage
/consultant show <slug>                            # print one consultant
/consultant edit <slug>                            # revise persona/triggers/seat with the user
/consultant train <slug> ["focus"]                 # exam-test and improve a consultant (Consultant Trainer)
/consultant audit [scope]                          # audit the whole council system and propose changes (Council Auditor)
/consultant seat <slug> member|on-call             # switch seat type
/consultant remove <slug>                          # delete (asks first)
```

Folders (see the spec): bundled `${CLAUDE_PLUGIN_ROOT}/consultants/`, personal `~/.claude/council/consultants/` (**default for new consultants**), project `$WORKSPACE/.claude/council/consultants/` (`--project`). Never write into `${CLAUDE_PLUGIN_ROOT}` — a plugin update would erase it — unless the user explicitly asks for a bundled consultant while working inside the plugin's own repo.

---

## `add "<specialty>"`

The goal is a consultant that **knows things the 19 built-in agents don't** and is **called at the right moments**. A vague persona ("an expert in psychology") is worse than none: it costs tokens and adds nothing. Work through these steps.

### 1. Classify

Decide `kind`:
- **academic** — a field of study (behavioral economics, epidemiology, exercise physiology, linguistics)
- **industry** — a market or regulated domain (digital health, fantasy sports, payments, legal tech)
- **project** — one of the user's own codebases or products (`--from` given, or the specialty names a repo)
- **other** — anything else (a methodology, a role like "customer of type X")

### 2. Check overlap

Compare the specialty with the built-in roster in `${CLAUDE_PLUGIN_ROOT}/commands/council.md` and with existing consultants in all three folders.
- Same slug or near-identical specialty already exists → tell the user and offer `edit` instead.
- Overlaps a built-in agent (e.g. "security expert" vs Skeptic/Cipher, "UX researcher" vs Advocate) → say which, and narrow the specialty to what that agent lacks (e.g. "clinical-trial statistics", not "data science"). Note the overlap; it becomes the anti-redundancy hint in the persona.

### 3. Research — ground the persona in real knowledge

**academic / industry / other:** use WebSearch (and WebFetch if needed) to collect, briefly:
- The field's core models and frameworks — what an expert reasons with
- Settled findings vs contested ones (and findings that failed to replicate, for academic fields)
- Standards, regulations, or bodies that constrain products in this domain
- The 3-5 mistakes non-experts most often make when building products here
- 3-6 canonical sources (books, review papers, standards, official guidance) — titles and URLs

**project:** read the project instead of the web, from the `--from` path (or ask for it):
- `CLAUDE.md`, `README*`, docs folders, architecture/decision notes
- The stack (`package.json`, `Package.swift`, `pyproject.toml`, …) and top-level layout
- Recent direction: `git log --oneline -30`
- Record the files worth re-reading as `sources` (use `~`-relative paths so the file is portable)

Keep research proportionate: a few minutes, enough to write concrete heuristics. Do not paste research dumps into the persona.

### 4. Pick the seat

Recommend, then let the user decide in step 6:
- **project** → `member`: it should shape the design from Round 1 whenever its repo is involved
- **academic** → `on-call`: corrects and informs; the members own the design
- **industry** → `on-call` by default; `member` if the user builds in that industry regularly and wants its view in every relevant session
- `--seat` given → use it

### 5. Draft

Start from `${CLAUDE_PLUGIN_ROOT}/consultants/_template.md`. Fill in:
- **Frontmatter**: `name` (2-3 words, title case), `slug` (kebab-case, also the file name), `description` ("Consultant — <3-6 comma-separated topics>"), `specialty`, `kind`, `seat`, `color` (pick one not used by another consultant or the built-in roster), `triggers` (8-15 lowercase keywords and short phrases a user would actually type when this specialty matters — include jargon and plain-language forms), `sources` (if any), `model: inherit`.
- **Body**: every section of the template, written from the research. Heuristics must be specific and actionable ("Variable rewards increase engagement but erode trust in health apps — prefer predictable feedback for medical metrics"), not generic ("Consider user psychology"). Include the overlap note from step 2 under Known Blind Spots or Boundaries.

### 6. Confirm

Show the user, via `AskUserQuestion`, a compact preview in the question text — name, kind, seat (with one line on what that means), specialty, triggers, sources, and the 3 strongest heuristics — with options:
- **Save** — write it
- **Switch seat** — flip member/on-call, then save
- **Revise** — ask what to change, redraft, confirm again
- **Cancel**

### 7. Save and check

- Write to the chosen folder (`mkdir -p` first). File name = `<slug>.md`.
- Parse the frontmatter back (e.g. `python3 -c` with `yaml.safe_load`, or by reading it) and confirm the required fields from the spec are present and `seat` is `member` or `on-call`.
- Tell the user, in two or three lines: where it was saved, and when it will show up ("seated candidate whenever an idea mentions <top triggers>" or "on call; summoned after Round 1 when a <specialty> question comes up"). Suggest a one-line `/agentic-council:council --quick "<idea>"` that would exercise it.

---

## `list`

Glob all three folders (skip `_*.md`), apply the slug override order, and print one table:

| Consultant | Slug | Kind | Seat | Scope | Seated | Summoned | Last used | Last trained (score) |

Usage counts come from the `consultants` key of `~/.claude/council/registry.json` (blank when absent). Mark overridden files as `(overridden by <scope>)`. If there are none, say so and suggest `/consultant add "<specialty>"`.

## `show <slug>`

Print the resolved file (the highest-priority scope) and its path.

## `edit <slug>`

Read the file, ask the user what to change (or take it from the arguments), apply the change, rerun the overlap check if the specialty changed, confirm with a preview as in `add` step 6, and save in place. Editing a **bundled** consultant: copy it to the personal folder first and edit the copy, so the change survives plugin updates.

## `train <slug> ["focus"]`

Runs **Consultant Trainer** on another consultant. Resolve the trainer by slug `consultant-trainer` (personal and project copies override the bundled one) and **adopt its persona yourself** for the whole run: the conductor is the trainer, so the training logic stays out of extra subagent contexts. Follow its Training Loop exactly. An optional focus ("pricing facts", "triggers") narrows the exam to that area while still including 2 regression questions.

Files (create with `mkdir -p`):
- Exam: `~/.claude/council/training/<slug>/exam.md`, with questions, question types, reference answers, sources and rubrics. If an exam already exists, run it first **unchanged** as a regression check, then add or replace questions (keeping at least half of the old ones).
- Answers and grades per run: `~/.claude/council/training/<slug>/<YYYY-MM-DD>-baseline.md` and `-revised.md`.

Rules:
- Exam takers are blind `general-purpose` subagents on `model: sonnet`: one spawn for the baseline and one for the re-test, each answering every question in a single reply. Never show them the reference answers.
- `train consultant-trainer` and training an `off-bench` consultant are refused: off-bench tools have no exam domain.
- The target is a **bundled** consultant: write the revised version as a personal copy (`~/.claude/council/consultants/<slug>.md`). The bundled file is never edited.

Approval: show the Training Report (compact) and the diff, then ask via `AskUserQuestion` with the before/after score in the question text:
- **Apply**: back up the current file to `~/.claude/council/consultants/.history/<slug>-<YYYY-MM-DD-HHMM>.md`, write the revised persona, and validate the frontmatter as in `add` step 7
- **Apply some**: ask which changes to keep, apply those, re-test once more if any change touches facts
- **Keep exam only**: change nothing; keep the exam for next time
- **Discard**

When the re-test shows no improvement, say so plainly and recommend **Keep exam only**.

Record the run in `~/.claude/council/registry.json` under `consultants.<slug>.training`: `[{ "date", "baseline", "revised", "applied": true|false }]`.

## `audit [scope]`

Runs **Council Auditor** (slug `council-auditor`; personal and project copies override the bundled one). **Adopt its persona yourself** and follow its Metrics, Verdicts and Output sections. Scope: `all` (default), `members`, `consultants`, `engine`, `sessions`, or one member or consultant slug.

### 1. Gather evidence (cheaply)

- Sessions: every workspace in `~/.claude/council/global-registry.json`, every dir under `<workspace>/.claude/council/sessions/`. A missing workspace or session dir is recorded as such and skipped.
- For more than 3 sessions, fan out one `general-purpose` subagent per session on `model: sonnet`. Each reads that session's `session.md`, `interview-summary.md`, `design.md` (or `design-sketch.md` / meeting notes), the round file names and the round 2 stances, `consultations/`, and `plan.md` / verification state. It returns a **capped JSON digest**: roster, loaded skills, tension pairs with final stances, each Decision Log and Tension Resolution row traced to its originating members, memos and whether they were cited, interview answers cited in the design, mode, profile, and plan follow-through. Keep raw round texts out of the conductor's context. For 3 or fewer sessions, read them directly.
- System: in the user's fork `~/Developer/agentic-council` (fall back to `${CLAUDE_PLUGIN_ROOT}` read-only), read `commands/council.md` (roster, modifiers, challenge rules), the engine's section headings plus the sections the scope needs, persona file sizes (`wc -l agents/council-*.md consultants/*.md`), and all consultant folders.
- Usage: `~/.claude/council/registry.json`.
- Earlier audits: `~/.claude/council/audits/*.md`. Check each past proposal marked applied against its stated measure.

### 2. Analyse and report

Compute the metrics, assign verdicts (respecting the 3-session minimum), write process findings and ranked proposals. Save the full report to `~/.claude/council/audits/<YYYY-MM-DD>.md`, with a section at the end listing each proposal's id, size, status (`proposed`) and measure. In chat, show only: evidence base, the scorecard rows whose verdict is not `keep` or `insufficient data`, the top process findings, and the proposal list (id, size, one line each).

### 3. Act, with the user choosing

Ask via `AskUserQuestion` (multi-select, proposals listed by id, size and one line in the question text):
- **S / M proposals selected** → make the change in `~/Developer/agentic-council` on branch `audit/<YYYY-MM-DD>`, run `scripts/validate.py` and `claude plugin validate .`, open a PR on the fork, and summarise the diff. Merging and updating the plugin happen only after the user says so. Changes to personal or project consultants are made in place, with a backup to `.history/`.
- **L proposals selected** → do not patch. Write a brief to `~/.claude/council/audits/<YYYY-MM-DD>-<id>-brief.md` (problem, evidence, proposal, constraints, measure) and offer to start `/agentic-council:council "<proposal>"` with `~/Developer/agentic-council` as the workspace and the brief as context.
- **retrain verdicts** → offer `/agentic-council:consultant train <slug>`.
- Mark every proposal in the saved report as `applied`, `pr-open`, `council`, `deferred` or `rejected`.

The auditor never edits engine, member or skill files without this approval step, and never edits the synced plugin copy or `${CLAUDE_PLUGIN_ROOT}`.

## `seat <slug> member|on-call`

Change the `seat` field only (copy bundled files to personal first, as above). Print what the new seat means in one line.

## `remove <slug>`

Show the path and ask for confirmation, then delete. Bundled consultants cannot be removed: offer to override them with a personal copy set to `seat: on-call`, or add `disabled: true` to a personal copy — the engine skips files with `disabled: true`.

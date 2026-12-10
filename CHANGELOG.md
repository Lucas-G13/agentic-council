# Changelog

All notable changes to agentic-council are documented here. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.8.0] - 2026-12-09

From the first Council Auditor run (5 sessions, 2 workspaces).

### Changed
- **Round 3 is delta-only** (≤400 words: changes since R1, concessions, non-negotiables at risk, new implementation notes). Synthesis reads R1 plus the R3 deltas. (P1)
- **Round 1 length budget**: position ≤900 words, skill appendices ≤600 and only where they drive a decision. (P2)
- **Decision Log gains a Source column** (member plus round file, or interview, user or conductor) and an attribution rule against unsupported "all members", "outvoted" and "consensus" claims; the synthesis schema requires `source`. (P3)
- **Sync state**: one step writes phase and status to session.md, session-state.json, the index and the global registry together; `--cleanup` starts with a reconcile pass that repairs disagreeing records from the artifacts. (P4)
- **Workflow script by reference**: roster `skillPaths` and `interviewTranscriptPath` replace inlined text, so `run-deliberation.js` stays small enough to approve. (P5)
- **Architect floor**: always seated when the plan changes stored data or code structure. (P6)
- **Interviews**: low-stakes defaults collapse into one "I'll assume these" question; the rest go to real trade-offs; overturned answers are logged. (P8)
- Removed the modifier, tension and task rules for the held-back Forge, Foundry and Accountant agents from council.md. (P9)

### Added
- **As-built note** appended to design.md at Cleanup. (P7)
- **Post-build review** (Skeptic-led, read-only, on the whole build diff) as a default verification step; high and medium findings block completion. (P10)

## [1.7.0] - 2026-12-09

### Added
- **Council Auditor and `/consultant audit [scope]`.** Audits the council system from evidence: past sessions in every workspace (traced to Decision Log and Tension Resolution rows, Round 2 stance changes, memo citations, plan follow-through), usage telemetry, and the plugin source. Scores each member and consultant on selection rate, influence, unique contribution and token weight, with a verdict (keep / sharpen / retrain / merge / bench / cut / insufficient data). Proposes changes ranked by impact and effort. S/M proposals become a PR on the fork after approval; L proposals become a brief and a council session on the plugin itself. Reports persist in `~/.claude/council/audits/` so later audits can check whether past changes worked.

## [1.6.0] - 2026-12-09

### Added
- **Consultant Trainer and `/consultant train <slug>`.** Exam-based improvement of a consultant: the trainer writes 8-12 questions (realistic council questions, misconception traps, boundary checks) with researched reference answers and 1-5 rubrics. A blind Sonnet subagent takes the exam with the current persona as a baseline, the trainer diagnoses the failures and drafts a minimal revision, and the same exam is re-run. The revision is applied only after you approve it, with the old version backed up to `.history/`. Exams persist in `~/.claude/council/training/<slug>/` as regression tests.
- **`seat: off-bench`** for tool consultants that the engine never scores, seats or summons.

## [1.5.0] - 2026-12-09

### Added
- **Consultants.** User-defined specialists (academic fields, industries, your own projects), one Markdown file each, loaded from the plugin's `consultants/`, `~/.claude/council/consultants/` (personal, survives updates) and `<workspace>/.claude/council/consultants/`. Each has a seat type: `member` consultants are scored and seated like built-in agents (counting against the 7 cap); `on-call` consultants take no seat and are summoned after Round 1, at most 2 per session (3 in deep mode), to write a Consultation Memo that every member sees in Rounds 2-3 and that synthesis records under `## Consultant Notes`. Spec: `references/consultants.md`.
- **`/consultant` command.** `add "<specialty>"` classifies the specialty, checks overlap with the roster, researches the field (or reads the repo, for project consultants), drafts a persona from `consultants/_template.md`, confirms with the user and saves it. Also `list`, `show`, `edit`, `seat`, `remove`.
- Bundled example consultants: `behavioral-scientist` (academic, on call) and `digital-health` (industry, member).
- `council-deliberation.template.js` gains a `Consult` phase and the `consultants` / `maxConsultations` inputs; roster entries accept a `persona` field so consultants spawn as `general-purpose` without being registered subagent types.
- `scripts/validate.py` checks bundled consultant frontmatter.

## [1.4.0] - 2026-07-14

### Added
- **Live session page.** Every mode except `--brainstorm` opens `session.html` at session start: a single self-contained page that fills in as the session progresses (interview Q&A and detail asides, the scored bench with lens colors, deliberation positions card by card, tension pairs, challenge exchanges, the design verdict, PRD scope, verification status). A stdlib-only python scribe (`references/render-session.py`, copied into each session dir with its template) regenerates the page after every artifact write; the page auto-refreshes from disk every 10 seconds and drops the refresh tag when the session completes. Deliberation agents rerun the scribe themselves via the new optional `scribePath` input on `council-deliberation.template.js`, so positions appear on the page as they finish. Degrades silently without python3 or a browser.
- **HTML design verdict.** At the design-approval touchpoint (standard/deep/guided), the synthesis payload renders as `design.html` from `references/design-verdict.template.html` (lens-color spectrum, tension ledger, decision log) and opens in the browser. Presentation only: `design.md` stays the artifact of record.
- **Touchpoint Presentation Contract** (engine section). Every `AskUserQuestion` must be self-contained in chat: no "see the detail above", no file-path-only context. Conductor detail asides print compactly in chat, land in `$SESSION_DIR/detail-<n>.md`, and appear in full on the live page. Fixes sessions where users were asked to decide against context they could not see.

### Changed
- Session dirs gain `session-state.json` (live page state: phase, roster, tension pairs), `session.html`, and pinned copies of the scribe and its template. `--resume` reopens the live page.

## [1.3.0] - 2026-06-25

### Changed
- **Deliberation modes prefer agent teams over workflows.** `standard`, `auto`, `guided`, and `deep` (Phase 3) now resolve to `teams-preferred`, degrading to the workflow path (then sequential) when `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` is unset. Workflow subagents are stateless, so the deliberation script re-injects the project context, each member's full skill content, and prior-round positions on every spawn (~17-21 re-primings for a 5-agent / 3-round run); teams keep that context across rounds and pay priming roughly once per teammate. Same deliberation logic and on-disk artifacts, materially fewer tokens (Mode-table budgets ~halved). The workflow path is retained as the degradation target and keeps deterministic resume; the deep-audit path (5D / `--audit`) stays on workflow for its loop-until-convergence token-budget ceiling.

### Fixed
- **Slash commands now register.** `plugin.json` declares a `commands` array (`council`, `brainstorm`, `deepen`, `handover`, `ship`, `finance-council`, `people-council`, `revenue-council`). Claude Code 2.1.x only registers a plugin's `commands/*.md` as invokable slash commands when `plugin.json` lists them; without it every command file was absorbed as a skill, so bare `/council` failed with "Unknown command" and only `/agentic-council:council` existed. `_council-engine.md` is an include (no frontmatter) and is intentionally excluded.

## [1.2.0] - 2026-06-10

### Added
- **Cost profiles** — `--profile lean|balanced|max` on every council command, with a per-theme `DEFAULT_PROFILE` variable. Models are routed by spawn site: lean runs positions/converge on Sonnet with fresh Opus one-shots for Round 2 challenges; max upgrades challenges to Fable. Profile persists in `session.md`/`index.json` and survives `--resume`.
- **Cost transparency** — the roster-approval gate now shows an estimated token range (mode × profile, scaled by agent count) and echoes the conductor's current `/model`. Quick/auto modes print a non-blocking one-liner.
- **Workflow-backed deliberation** — standard/auto/deep/guided deliberation runs as a background dynamic workflow (`references/workflows/council-deliberation.template.js`): parallel positions, a tension-pairing judge, paired challenges, convergence, and synthesis, with round texts kept out of the conductor's context and only the structured Decision Log/Tension Resolutions returned. Guided mode splits into two invocations at the positions gate.
- **Workflow-backed deep audit** — Phase 5D/`--audit` runs as `references/workflows/council-audit.template.js`: zone waves, gap-detection judge between passes, loop-until-convergence with a hard token budget; replaces the conductor checkpoint/respawn machinery on this path. On-disk audit artifacts unchanged.
- **`docs/ARCHITECTURE-EVAL.md`** — the design record: v1.1 strengths/gaps, the enterprise vs Max cost personas, and the per-phase workflows-vs-teams rationale.
- **README Cost guide** — profile table, token estimates, and persona guidance (API-billed lean vs Max-plan max).
- `scripts/validate.py`: agent `model` frontmatter must be a tier alias or `inherit` (pinned `claude-*` IDs are errors); workflow templates referenced by the engine must exist and carry `export const meta`.

### Changed
- **The experimental agent-teams flag is no longer required.** The engine's hard-exit preflight is replaced by an orchestration capability check that resolves a backend per mode (workflow → teams → sequential) and never exits. `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` is now optional, unlocking `--meet` live steering and Path A team execution; both degrade gracefully without it.
- All 38 agent files: `model: "claude-opus-4-6"` (two generations stale) → `model: inherit`. The engine passes an explicit tier alias on every spawn per the routing table, so agents track the latest models and respect the session profile.
- Quick mode runs as inline parallel Task calls (no team, no workflow). Brainstorm's hardcoded sonnet now references the routing table (same value).
- Mode table gains Backend and Budget columns; INSTALL.md requirements lead with Claude Code ≥ 2.1.154 + dynamic workflows; README fixes the 5–9 vs 3–7 agent-count inconsistency.
- Cleanup only sends teammate shutdown/`TeamDelete` on the teams backend.

### Unchanged (per positioning charter)
- `/council`'s 19 specialists + Steward roster, all agent personas, all skills.
- Session directory layout, index/registry schemas, resume slugs, archive format. Pre-v1.2 sessions resume as `balanced` profile with backend re-detected.

## [1.1.1] - 2026-05-06

### Changed
- `plugin.json` and `marketplace.json` now carry an explicit `version` field. Without it, every commit on `main` would register as a new "version" for installed users. With explicit versioning, updates land only when this field bumps. Required ahead of an Anthropic plugin directory submission.
- `scripts/validate.py` extended to recognize `finance-`, `people-`, and `revenue-` prefixes for skills and agents shipped under sibling councils. Engineering-only roster checks remain in place for `/council`. v1.1.0's CI broke against the v1.0.x validator; this restores green CI.
- `scripts/validate.py` now enforces that `plugin.json` and `marketplace.json` carry matching, semver-shaped `version` fields. Catches the gap that prompted this patch from regressing.

### Removed
- Empty placeholder directory `skills/people-job-description/` (scaffolded in v1.1.0 but no SKILL.md was ever shipped — actual people skills are tracked for v1.2).

## [1.1.0] - 2026-05-06

### Added
- **Sibling councils** for non-engineering knowledge work, each with its own slash command, conductor, roster, and session directory:
  - `/finance-council` — Comptroller conducting Controller, Tax, FP&A, Treasurer, Auditor, Capital, RegRep (7 specialists).
  - `/people-council` — Chair conducting Talent, PeoplePartner, TotalRewards, LearnDev, DEI, PeopleOps (6 specialists).
  - `/revenue-council` — Quartermaster conducting AE and SDR (2 specialists; 5 more tracked for v1.2).
- **6 finance skills:** `finance-reconciliation`, `finance-journal-entries`, `finance-close-checklist`, `finance-tax-research`, `finance-controls-audit`, `finance-variance-analysis`. People and revenue skills tracked for v1.2.
- **`references/positioning-charter.md`** codifying frozen surfaces (engineering elevator pitch, `/council` roster, Steward as sole Maestro) and sibling-council isolation rules.
- **`references/cross-council-handoff.md`** defining the structured handoff protocol when a session surfaces a question outside its council's domain. Mixed-roster sessions remain prohibited.
- Engine variable `$ACTION_PATHS` so themes can declare non-engineering Phase 5 outputs (memos, JE packages, account plans) without disturbing Path A team execution.
- Finance council departments added to `references/department-index.md`.

### Changed
- `plugin.json` and `marketplace.json` descriptions append a sibling-council acknowledgment after the unchanged engineering elevator pitch.

### Unchanged (per positioning charter)
- `/council`'s 19 specialists + Steward roster.
- `/council` and `/brainstorm` behavior, modes, and theme variables.
- README hierarchy (engineering-first lead, "Why", agent overview).

## [1.0.1] - 2026-05-05

### Added
- `scout-enterprise-search-strategy` skill for structured internal-knowledge searches across wikis, ADRs, postmortems, ticket systems, and chat archives. Brings Scout to 4 skills (60 total bundled skills).
- `PRIVACY.md` documenting the no-telemetry, no-network-egress posture.
- GitHub repo topics, homepage, and description aligned with the canonical hook.

### Changed
- `plugin.json` and `marketplace.json` descriptions standardized on the marketplace-ready hook: "Convene 20 agentic specialists on your hardest engineering problems. Distinct perspectives, unified design, actionable plans, every decision tracked."
- README rewritten to lead with the hook and surface persistence as a top-level value prop. Added "Example sessions" with three concrete walkthroughs.
- Em-dashes swept from all user-facing docs for consistent prose.
- `PLATFORMS.md` clarified that v1 is Claude Code only, with an honest assessment of why a Cowork port is not a clean adapter.

## [1.0.0] - 2026-05-04

### Added
- Initial release of agentic-council as a standalone Claude Code plugin.
- 20 council agents (`council-*`) covering systems, product, design, risk, and security perspectives.
- 59 department-bundled skills (4 architect, 3 skeptic, 4 advocate, 3 craftsman, 3 scout, 3 strategist, 4 operator, 3 chronicler, 3 guardian, 3 tuner, 3 alchemist, 3 pathfinder, 3 artisan, 3 herald, 3 sentinel, 3 oracle, 3 cipher, 3 warden, 2 prover).
- 6 slash commands: `/council`, `/brainstorm`, `/ship`, `/deepen`, `/handover`, plus the shared `_council-engine`.
- Self-hosted single-plugin marketplace at `.claude-plugin/marketplace.json`.
- Apache-2.0 licensed.
- GitHub Actions CI running `scripts/validate.py` and `claude plugin validate` on every push and pull request.
- Preflight check in the deliberation engine that detects missing `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` and exits with a friendly install message.

### Held back from v1.0.0
- **Forge** for microarchitecture, RTL security, physical-design security
- **Foundry** for chip design flow, verification methodology, SoC integration
- **Accountant** for accounting, tax, audit

These will ship in a future `agentic-council-ee` spin-off plugin.

[Unreleased]: https://github.com/dtsong/agentic-council/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/dtsong/agentic-council/releases/tag/v1.1.1
[1.1.0]: https://github.com/dtsong/agentic-council/releases/tag/v1.1.0
[1.0.1]: https://github.com/dtsong/agentic-council/releases/tag/v1.0.1
[1.0.0]: https://github.com/dtsong/agentic-council/releases/tag/v1.0.0

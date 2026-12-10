// Canonical deliberation workflow for agentic-council (all themes).
// The engine writes a per-session copy of this file with the single line marked
// "ENGINE REPLACES THIS LINE" rewritten to a literal `INPUT` object, then runs
// THAT copy via the Workflow tool's `scriptPath` (no `args` parameter). Passing
// large nested payloads through the runtime `args` global proved unreliable
// (roster.skillContent, interviewTranscript); injecting literals is deterministic.
// Everything below the INPUT line is invoked byte-for-byte unchanged.
//
// INPUT contract:
//   sessionDir          absolute path to $SESSION_DIR (must exist, with deliberation/round{1,2,3}/)
//   workspace           absolute workspace path
//   idea                the idea under deliberation
//   contextBlock        PROJECT_CONTEXT block text
//   interviewTranscript interview transcript (or topic summary)
//   pairingRules        $CHALLENGE_RULES text from the theme ("organic" or themed rules)
//   roster              [{ name, agentType, model, color, skillContent?, skillPaths? }]
//                       skillPaths (preferred): absolute SKILL.md paths the agent reads
//                       itself, so this script stays small enough to approve
//   interviewTranscriptPath  preferred over interviewTranscript: a file the agent reads
//   rounds              3 (default) | 1 for position-only invocations (quick-style, guided gate)
//   maxPairs            max tension pairs (default 4)
//   challengeModel      model tier for Round 2 challenge agents (null → each member's own model)
//   guidedFeedback      user feedback injected into pairing (guided mode, second invocation)
//   startAtRound        1 (default) | 2 to resume from pairing using round1 files on disk
//   surveyModel         model tier for the shared codebase-survey agent (cheap tier recommended)
//   designTemplate      reserved; "engine" = the engine's design.md section layout
//   scribePath          optional absolute path to render-session.py; when set, agents
//                       rerun the live session page after saving their round files
//   consultants         on-call consultants [{ name, slug, specialty, triggers, model, persona }]
//                       (see references/consultants.md); seated consultants live in roster[]
//                       with agentType "general-purpose" and a `persona` field
//   maxConsultations    max on-call consultants summoned after Round 1 (default 2)

export const meta = {
  name: 'council-deliberation',
  description: 'Council deliberation: parallel positions, tension-pair challenges, convergence, synthesis',
  phases: [
    { title: 'Survey', detail: 'one agent maps the codebase for all members to share' },
    { title: 'Position', detail: 'all members write positions in parallel' },
    { title: 'Consult', detail: 'on-call consultants answer domain questions raised in Round 1' },
    { title: 'Pairing', detail: 'judge selects 2-4 tension pairs from positions' },
    { title: 'Challenge', detail: 'pair members rebut each other' },
    { title: 'Converge', detail: 'all members write final positions' },
    { title: 'Synthesis', detail: 'conductor persona writes design.md' },
  ],
}

const INPUT = (typeof args !== 'undefined' && args) ? args : {}   // ENGINE REPLACES THIS LINE

const {
  sessionDir, workspace, idea,
  contextBlock = '', interviewTranscript = '', pairingRules = 'organic',
  roster = [], rounds = 3, maxPairs = 4,
  challengeModel = null, guidedFeedback = null, startAtRound = 1,
  surveyModel = null, scribePath = null,
  consultants = [], maxConsultations = 2, interviewTranscriptPath = null,
} = INPUT

if (!sessionDir || !idea || !Array.isArray(roster) || roster.length === 0) {
  throw new Error('council-deliberation requires inputs: sessionDir, idea, roster[]')
}

const POSITION_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    agent: { type: 'string' },
    coreRecommendation: { type: 'string' },
    summary: { type: 'string', description: 'Position summary in 120 words or fewer' },
    risks: { type: 'array', items: { type: 'string' } },
    dependencies: { type: 'array', items: { type: 'string' } },
    filePath: { type: 'string' },
  },
  required: ['agent', 'coreRecommendation', 'summary', 'filePath'],
}

const PAIRING_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    pairs: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          a: { type: 'string' },
          b: { type: 'string' },
          tension: { type: 'string' },
          whyItMatters: { type: 'string' },
        },
        required: ['a', 'b', 'tension', 'whyItMatters'],
      },
    },
  },
  required: ['pairs'],
}

const CHALLENGE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    agent: { type: 'string' },
    stance: { type: 'string', enum: ['Maintain', 'Modify', 'Defer'] },
    summary: { type: 'string', description: 'Exchange summary in 80 words or fewer' },
    filePath: { type: 'string' },
  },
  required: ['agent', 'stance', 'summary', 'filePath'],
}

const CONVERGE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    agent: { type: 'string' },
    summary: { type: 'string', description: 'Final position summary in 100 words or fewer' },
    nonNegotiables: { type: 'array', items: { type: 'string' } },
    filePath: { type: 'string' },
  },
  required: ['agent', 'summary', 'filePath'],
}

const SYNTHESIS_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    overview: { type: 'string', description: '2-3 sentence executive summary' },
    tensionResolutions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          tension: { type: 'string' },
          agents: { type: 'string' },
          resolution: { type: 'string' },
          reasoning: { type: 'string' },
        },
        required: ['tension', 'agents', 'resolution', 'reasoning'],
      },
    },
    decisionLog: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          decision: { type: 'string' },
          optionsConsidered: { type: 'string' },
          chosen: { type: 'string' },
          reasoning: { type: 'string' },
          source: { type: 'string', description: 'member(s) + round file that first proposed it, or interview/user/conductor' },
        },
        required: ['decision', 'chosen', 'reasoning', 'source'],
      },
    },
    designPath: { type: 'string' },
  },
  required: ['overview', 'tensionResolutions', 'decisionLog', 'designPath'],
}

const SUMMONS_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    summons: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          slug: { type: 'string' },
          questions: { type: 'array', items: { type: 'string' } },
          why: { type: 'string' },
        },
        required: ['slug', 'questions', 'why'],
      },
    },
  },
  required: ['summons'],
}

const MEMO_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    consultant: { type: 'string' },
    summary: { type: 'string', description: 'Memo summary in 100 words or fewer' },
    corrections: { type: 'array', items: { type: 'string' } },
    filePath: { type: 'string' },
  },
  required: ['consultant', 'summary', 'filePath'],
}

const byName = {}
for (const m of roster) byName[m.name] = m

const identityBlock = (m) => `You are ${m.name}, the ${m.color} Lens.${m.persona ? `

## Your Persona (you are a seated consultant; this replaces an agent file)
${m.persona}` : ''}

## Project Context
${contextBlock}

## The Idea
${idea}

## Interview Transcript
${interviewTranscriptPath ? `Read it at ${interviewTranscriptPath} before writing anything.` : interviewTranscript}`

const skillBlock = (m) => {
  const paths = Array.isArray(m.skillPaths) ? m.skillPaths : []
  if (paths.length) return `Read these skill files first and follow their Process steps:\n${paths.map((p) => `- ${p}`).join('\n')}`
  return m.skillContent || '(none loaded)'
}

// Live session page: non-fatal regeneration after each artifact save (F11).
const scribeNote = scribePath
  ? `\nAfter saving your file, run this exact command via Bash (non-fatal, it regenerates the live session page): python3 "${scribePath}" "${sessionDir}" || true`
  : ''

// ---- Survey: one shared codebase map (replaces N redundant explorations) ----
// Seven members each exploring the same repo costs ~30k tokens apiece. One
// shared map read from disk collapses that to a single survey + cheap reads.
const codebaseMapPath = `${sessionDir}/context/codebase-map.md`
if (startAtRound <= 1) {
  phase('Survey')
  await agent(`You are the council's codebase surveyor. Produce ONE shared map that every council member reads instead of each independently exploring ${workspace}.

Explore ${workspace} efficiently — sample entry points, configs, key modules, data models, test setup, and conventions. Do NOT read every file.

Write a concise map (target under ~1500 words) to ${codebaseMapPath} (create the directory if it does not exist) covering:
- Project shape: languages, frameworks, how it builds/runs, directory layout
- Key modules and their responsibilities, with paths
- Data models / schemas and where they live
- External integrations and system boundaries
- Testing setup and conventions
- Anything a reviewer must know before proposing changes

Return a one-line confirmation.`,
    { label: 'Survey', phase: 'Survey', model: surveyModel || undefined })
  log('Codebase survey complete — members share one map instead of exploring separately')
}

// ---- Round 1: Position (parallel) ----
let positions = []
if (startAtRound <= 1) {
  phase('Position')
  positions = (await parallel(roster.map((m) => () =>
    agent(`${identityBlock(m)}

## Your Loaded Skills
${skillBlock(m)}

## Round 1: Position
A shared codebase map is at ${codebaseMapPath} — read it FIRST to ground your
position in the actual code. Explore ${workspace} directly ONLY for specifics
your ${m.color} lens needs that the map does not already cover.
Ground your position using the Process steps from your loaded skills.

Write your position statement:
- Core recommendation (1-2 sentences)
- Key argument (1 paragraph)
- Risks if ignored (2-3 bullets)
- Dependencies on other agents' domains

Length budget: the position itself is at most 900 words. Skill appendices are
optional and at most 600 words in total: include only the parts of a skill's
output that drive a decision, not the full template.

Save the FULL position to ${sessionDir}/deliberation/round1/${m.name}.md and
return the structured summary (the summary field must stand alone — the
conductor reads only summaries).${scribeNote}`,
      { agentType: m.agentType, model: m.model, label: `R1:${m.name}`, phase: 'Position', schema: POSITION_SCHEMA }),
  ))).filter(Boolean)
  log(`Round 1 complete: ${positions.length}/${roster.length} positions`)
}

if (rounds === 1) {
  return { positions }
}

// ---- Consult: on-call consultants answer domain questions from Round 1 ----
const consultantBySlug = {}
for (const c of consultants) consultantBySlug[c.slug] = c
let memos = []
if (consultants.length > 0) {
  phase('Consult')
  const digest = positions.length
    ? JSON.stringify(positions, null, 2)
    : `(positions not in memory — read all files under ${sessionDir}/deliberation/round1/)`
  const decision = await agent(`You are the deliberation conductor deciding whether to call in on-call consultants.

## Round 1 Position Summaries
${digest}

## Consultants On Call
${consultants.map((c) => `- slug: ${c.slug} | ${c.name} | ${c.specialty} | triggers: ${(c.triggers || []).join(', ')}`).join('\n')}

Summon a consultant ONLY if their specialty would settle a factual or domain
question the members raised, assumed, or got wrong. For each summons give 1-3
concrete questions. Summon at most ${maxConsultations}. Returning an empty list
is a good outcome when nothing needs a specialist. Read the full files under
${sessionDir}/deliberation/round1/ when a summary is insufficient.`,
    { label: 'Summons', phase: 'Consult', schema: SUMMONS_SCHEMA })
  const summons = (decision.summons || [])
    .filter((s) => consultantBySlug[s.slug] && (s.questions || []).length)
    .slice(0, maxConsultations)
  log(`Consultants summoned: ${summons.map((s) => s.slug).join(', ') || '(none)'}`)
  memos = (await parallel(summons.map((s) => () => {
    const c = consultantBySlug[s.slug]
    return agent(`You are ${c.name}, an on-call consultant to a design council. You do not
debate or design; you answer questions in your specialty and correct domain errors.

## Your Persona
${c.persona}

## Project Context
${contextBlock}

## The Idea
${idea}

## Why You Were Called
${s.why}

## Questions
${s.questions.map((q, i) => `${i + 1}. ${q}`).join('\n')}

If your persona lists \`sources\`, read them first (expand ~ to the home
directory; skip and note any you cannot read). Then read every file under
${sessionDir}/deliberation/round1/.

Write a Consultation Memo to ${sessionDir}/deliberation/consultations/${c.slug}.md
(create the directory if needed) with three sections:
- Answers: one per question, each with confidence (high / medium / low) and evidence
- Corrections: domain claims in the Round 1 positions that are wrong or oversimplified, naming the member
- Not yet considered: what a specialist would raise that nobody did

Return the structured summary.${scribeNote}`,
      { agentType: 'general-purpose', model: c.model || undefined, label: `Consult:${c.slug}`, phase: 'Consult', schema: MEMO_SCHEMA })
  }))).filter(Boolean)
}
const memoBlock = memos.length
  ? `\n## Consultant Memos (domain experts called in after Round 1 — weigh them)\n${memos.map((m) => `- ${m.consultant}: ${m.summary} (full memo: ${m.filePath})`).join('\n')}\n`
  : ''

// ---- Pairing: judgment over R1 summaries (genuine barrier) ----
phase('Pairing')
const positionDigest = positions.length
  ? JSON.stringify(positions, null, 2)
  : `(positions not in memory — read all files under ${sessionDir}/deliberation/round1/)`
const pairing = await agent(`You are the deliberation conductor selecting tension pairs.

## Challenge Rules
${pairingRules}

## Round 1 Position Summaries
${positionDigest}
${memoBlock}${guidedFeedback ? `\n## User Feedback To Weigh\n${guidedFeedback}\n` : ''}
Identify 2-${maxPairs} tension pairs — members whose positions directly
contradict, compete for resources, clash on priorities, or surface a real
trade-off that would change the design. Read the full position files under
${sessionDir}/deliberation/round1/ when a summary is insufficient. Member
names must come from: ${roster.map((m) => m.name).join(', ')}.`,
  { label: 'TensionPairing', phase: 'Pairing', schema: PAIRING_SCHEMA })

const validPairs = (pairing.pairs || [])
  .filter((p) => byName[p.a] && byName[p.b] && p.a !== p.b)
  .slice(0, maxPairs)
log(`Tension pairs: ${validPairs.map((p) => `${p.a}<>${p.b}`).join(', ') || '(none — converging directly)'}`)

// ---- Round 2: Challenge (parallel across pair members) ----
let challenges = []
if (validPairs.length > 0) {
  phase('Challenge')
  challenges = (await parallel(
    validPairs
      .flatMap((p) => [[p.a, p.b, p.tension], [p.b, p.a, p.tension]])
      .map(([selfName, otherName, tension]) => () => {
        const m = byName[selfName]
        return agent(`${identityBlock(m)}

## Round 2: Challenge
Your own Round 1 position is at ${sessionDir}/deliberation/round1/${selfName}.md — read it first; it is YOUR prior work.
${otherName}'s position is at ${sessionDir}/deliberation/round1/${otherName}.md — read it next.

The tension under examination: ${tension}
${memoBlock}
Respond using your Challenge format:
- Summarize their position
- State: Maintain, Modify, or Defer
- Your reasoning (1 paragraph)

Save the FULL response to ${sessionDir}/deliberation/round2/${selfName}-responds-to-${otherName}.md
and return the structured summary.${scribeNote}`,
          { agentType: m.agentType, model: challengeModel || m.model, label: `R2:${selfName}->${otherName}`, phase: 'Challenge', schema: CHALLENGE_SCHEMA })
      }),
  )).filter(Boolean)
}

// ---- Round 3: Converge (parallel, all members) ----
phase('Converge')
const exchangeSummary = challenges.length
  ? challenges.map((c) => `- ${c.agent}: ${c.stance} — ${c.summary}`).join('\n')
  : '(no tension pairs were challenged this session)'
const finals = (await parallel(roster.map((m) => () =>
  agent(`${identityBlock(m)}

## Round 3: Converge
Your Round 1 position is at ${sessionDir}/deliberation/round1/${m.name}.md — read it first; it is YOUR prior work.

Here is what happened in the Challenge round:
${exchangeSummary}
${memoBlock}
Write your final position as a DELTA from your Round 1 file, at most 400 words.
Do not restate anything that is unchanged; synthesis reads your Round 1 file too.
- Changes since Round 1 (what you now recommend differently, and why)
- Concessions made and to whom
- Non-negotiables (only those still at risk)
- Implementation notes that are new

Save the FULL final position to ${sessionDir}/deliberation/round3/${m.name}.md
and return the structured summary.${scribeNote}`,
    { agentType: m.agentType, model: m.model, label: `R3:${m.name}`, phase: 'Converge', schema: CONVERGE_SCHEMA }),
))).filter(Boolean)
log(`Round 3 complete: ${finals.length}/${roster.length} final positions`)

// ---- Synthesis: write design.md, return only the structured payload ----
phase('Synthesis')
const synthesis = await agent(`You are the deliberation conductor synthesizing the unified Design Document.

Read ALL files under ${sessionDir}/deliberation/round1/ and the deltas under
${sessionDir}/deliberation/round3/ (Round 3 records only what changed since
Round 1), plus round2/ where stances shifted. The idea: ${idea}

Write the Design Document to ${sessionDir}/design.md with exactly these sections:
# Design Document: <Idea>
## Overview (1-2 paragraph executive summary)
## Architecture / ## User Experience / ## Risk Assessment / ## Quality Strategy
   (one section per participating perspective: ${roster.map((m) => m.name).join(', ')})
${memos.length ? `## Consultant Notes (read ${sessionDir}/deliberation/consultations/: per memo, who was asked what, and what changed in the design)\n` : ''}## Tension Resolutions (table: Tension | Agents | Resolution | Reasoning)
## Decision Log (table: Decision | Options Considered | Chosen | Reasoning | Source)
   Source = member(s) plus the round file that first proposed it, or "interview",
   "user" or "conductor". Never claim "all members", "outvoted" or "consensus"
   without file evidence.

Return the structured payload mirroring the two tables — the conductor presents
your payload to the user without re-reading the file.${scribeNote}`,
  { label: 'Synthesis', phase: 'Synthesis', schema: SYNTHESIS_SCHEMA })

if (budget.total) log(`Token budget: ${budget.spent()} spent of ${budget.total}`)

return {
  pairs: validPairs,
  positions: positions.map((p) => ({ agent: p.agent, summary: p.summary })),
  consultations: memos.map((m) => ({ consultant: m.consultant, summary: m.summary, filePath: m.filePath })),
  finals: finals.map((f) => ({ agent: f.agent, summary: f.summary, nonNegotiables: f.nonNegotiables || [] })),
  ...synthesis,
}

# Ep1 Playbook

**How Episode 1 was made, and how to make Episode 2.**

Written after Episode 1 (7:06 full cut, 90 s feed cut, 4:5 vertical). Everything here is something that was actually done or found on the way, with the file where it lives. Where a thing was added to the project outside the work described here, it is marked **(not verified)**.

## 1. The pipeline in one page

```text
concept.md / thoughts.md          the idea and the 6-part plan
        │
        ▼
article.md      one per episode: the story, written first, as reading (not narration)
        │
        + facts.md  (only claims allowed in the script, each with a source)
        ▼
build_script.py  the beat list (scene, seconds, spoken, on-screen, visual, sound)
        │         writes script.md  → checked with video-script's check_script.py
        ▼
narration.ts     generated from script.md (beat number, start, end, spoken text)
        │
        ▼
timing.ts        scene = contiguous run of beats; beatFrames("A", 3) gives local frames
        │
        ▼
scenes/SceneA..I.tsx   one file per scene, built by sub-agents in parallel
        │
        ▼
index.tsx (full)  +  cut.tsx (90 s feed cut)  +  audio (narrate.py, soundtrack.tsx)
```

Rule that held up: **words first, then pictures, and the script is generated, never hand-edited downstream.** When the story changed (unit tests → reconciliation → ruler), only `build_script.py` and the scene files had to change; captions, timing and the cut followed automatically.

## 2. Skills used, and what each gave us

| Skill (in `.agents/skills`) | Used for | Verdict for Ep2 |
| --- | --- | --- |
| `remotion-best-practices`, `remotion-markup` | Rules for animation (drive everything from `useCurrentFrame`, no CSS transitions), easing, fonts, effects | Read the general rules once per session. Most of its effects need WebGL and were not used. |
| `video-script` (vargHQ, MIT) | Script table format, `check_script.py` (pace, hook time, AI tells, numbers not in facts.md), strategies such as but/therefore | **Keep using.** Run the checker on every script. Its "defaults to replace" table is the best single edit pass. |
| `story-craft` (own, adapted from danjdewhurst/story-skills, MIT) | Series arc, Story Circle per episode, try/fail ladder, setups and payoffs, controlling idea | **Keep using.** Fill the setups/payoffs table in each article's notes; Ep2 must pay off Ep1's. |
| `find-references` (vargHQ) | Brief, never board, reference cards, measured palette, board.html. Output in `refs-ep1/` | Done for the series look. Re-run only if the look changes. It makes network calls and can invoke the local `claude`/`codex` CLI; read before running. |
| `video-moodboard`, `paper-shaders`, `title-design`, `kinetic-type-art`, `transition-craft` | Installed, **not used**. Grain is a generated PNG; transitions are plain fades inside the scene shell | Skip unless a specific need appears. |

Packages: only `remotion`, `@remotion/paths` (plant stem growth) and `@remotion/google-fonts` (Newsreader, JetBrains Mono) are used by the current build. `transitions`, `rough-notation`, `shapes` and `noise` are leftovers from the first, rejected look and can be removed.

## 3. Writing techniques (article → script)

1. **Concrete scene first, idea second.** Open mid-problem in second person, with a specific artefact (a diff, a reconciliation card), not a claim.
2. **Try/fail ladder, three rungs.** Each fix fails because of the previous fix. The new model appears only after the second failure.
3. **Reader is the protagonist.** Start belief → obstacle → end belief; write both in the article's notes and check the end belief is the next episode's start.
4. **Metaphor earned late and flagged.** The plant appears as a sketch "not a proof", and each plant term maps to an engineering mechanism.
5. **Two replays.** Return to the opening scene with the new design (Thursday, again) and show the other half working (Monday, again).
6. **Name the objection where the reader raises it** ("we have most of this already") and answer it in a section of its own.
7. **Say what it costs.** A "what it costs" section with the hypothesis caveat kept in every episode.
8. **Setups and payoffs table** in the article notes. Every planted image or phrase has a row.
9. **Hand-off:** end on a bigger question; tease the next part without answering it.
10. **Replace the video-script defaults:** no "have you ever wondered", no three adjectives, no "it's not X, it's Y" (the checker flags it), mixed sentence lengths, numbers only from `facts.md`.

Problems found the hard way, worth checking in Ep2:

- **A weak example sinks the argument.** Ep1's first example (agent edits a unit test) failed because agents usually write their own tests. The fix was a check the agent cannot touch that it still loses to. Ask "would an engineer say 'so just lock it'?" before committing to an example.
- **Deterministic means no model in the judging path.** A model judge can be talked round.
- **Single numbers are proxies.** The ruler became four measures with floors; each is still a proxy (Goodhart applies to each).
- **Invented details must be labelled.** Keep a "thought-experiment details (invented)" list in `facts.md` and a "not available (do not state)" list.

## 4. Script and timing mechanics

- `build_script.py` holds the beat list: `(scene, seconds, spoken, on_screen, visual, sound)`. Run it from the episode folder; it writes `script.md` with contiguous times and prints the scene ranges to paste into `timing.ts`.
- Check: `python .agents/skills/video-script/scripts/check_script.py script.md`. Aim for 0 fail, 0 warn. Pace was ~125 wpm (deliberately slow, room for drawing).
- `narration.ts` is regenerated from `script.md` (small Python snippet used in-session; it is a regex over the table rows).
- `timing.ts`: `SCENE_DEFS` (scene id, name, beat range), `sceneInfo(id)`, `beatFrames(id, n)`, `TOTAL_FRAMES`. Scenes derive their timing from these, so retiming means changing seconds in `build_script.py`.
- **Cut (feed version):** `cut.tsx` plays excerpts of the built scenes from a chosen beat with its own shorter captions; `CutContext` in `kit/Scene.tsx` suppresses the scene's own captions and fades. Empty `text` in a segment continues the previous caption across that segment's time.

## 5. Visual system (the foundation to reuse)

Source of truth: `refs-ep1/DESIGN.md` (colours with their measured source), `refs-ep1/never.md` (reject-if tests), `design-brief.md` (decisions), `src/theme.ts` (the same values in code).

- **Format:** 1080 × 1350, 30 fps, LinkedIn on a phone, mostly muted. Captions are always on, 46 px serif, in a reserved band y = 1130–1300. Content stays above y = 1110. On-screen text ≥ 30 px, code 30–36 px.
- **Feel:** calm, essay-like, not dark, not alarming. Palette from measured references (Hammershøi interiors for light; a notebook for paper; Leonardo red chalk for "not working"). **Green only for things that grow or work; muted chalk-terracotta for failure; no saturated red; night is warm mauve with a lamp pool, never black or blue.**
- **Visual grammar:** story scenes (the kitchen, lamp at night, window light in the morning) alternate with notebook scenes (ink diagrams on paper). Failure is a crossed line, an underline, a faded stamp. No flashing, shaking, bouncing, glow or particles. **No people**; "you" is a hand or an eye icon.
- **Motion:** lines draw on (0.6–1.0 s, `EASE_INK`), things settle, never pop; wobble filter on everything for a hand feel; paper grain over every frame.
- **What failed first (do not repeat):** dark gradient backgrounds, neon glow, particles, flat clip-art, alarm red, WRONG stamps, hand-coded primitive shapes. Public-domain engraving cut-outs also failed (halos, stray shadows, no digital objects such as laptops).
- **What worked:** MIT line icons (Tabler) drawn on stroke by stroke + a hand-built plant and pot + SVG wobble + grain. 84 icons are in `src/assets/icons` with their licence; `icons.generated.ts` is generated from them (re-run the small converter if icons are added).

## 6. The shared kit (`src/kit`, import from `../../../kit`)

| File | Gives you |
| --- | --- |
| `anim.ts` | `useProgress`, `useProgressSec`, `progressAt(frame,start,dur)`, `EASE_INK`, `EASE_SETTLE`, `clamp` |
| `Scene.tsx` | `Scene` (fade in/out, grain, captions), `Paper` (paper / wall / night), `Sketch` (wobble wrapper), `Grain`, `CutContext` |
| `Captions.tsx` | Always-on captions generated from the script, chunked to ≤ 80 characters; `captionTone` can be a function of frame (paper text on night) |
| `Icon.tsx` | Draw-on line icon, 84 names |
| `Drawing.tsx` | `Plant` (stem + leaves growing with `growth` 0–1), `Pot`, `PottedPlant`, `Leaf`, `WindowFrame`, `LampPool`, `WindowLight` |
| `Kitchen.tsx` | The shared kitchen: `day` 0 night → 1 morning, plant growth, laptop/mug/invoices, `KITCHEN` coordinates to overlay |
| `Marks.tsx` | `InkPath`, `Underline`, `DashedRect`, `InkRect`, `CodeCard` (diff washes, indentation preserved), `Words` |
| `Ruler.tsx` | `Ruler` (measure bars with dashed floors), `ReconCard` — **Ep1-specific; for Ep2 reuse the ruler, replace the reconciliation card** |
| `Placeholder.tsx` | Title card used for episodes not built yet |

Kit requests the Ep1 agents raised and nobody did yet: a `Kitchen` laptop-lid option; fade-in props for mug/invoices; a `wash`/fade prop on `Plant` (Scene E has a local copy in `scenes/e/InkPlant.tsx`); a lock badge with its own backing (the icon is invisible on the dark wall); a dashed-outline option on `Leaf`.

## 7. Building scenes with sub-agents (what worked)

- **Foundation first, then fan out.** One person writes the kit, theme, timing and a shared kitchen; then one sub-agent per scene (9 for Ep1), all in parallel, each owning **one scene file, one helper folder and one preview entry** (`src/dev/scene<X>.entry.tsx`) so a bug in one scene never blocks another.
- **Give them a written guide.** `docs/scene-build-guide.md` is the brief used: read-first list, file ownership, canvas rules, kit reference, look rules, preview command, review checklist, final-report format. For a revision pass use the pattern in `docs/ep1-revision-guide-example.md` (what changed in the story, new kit pieces, a per-scene change list), then message the same agents; they keep their context.
- **Quality loop each agent runs:** render ≥ 3 frames per beat plus first and last, stitch into a contact sheet with PIL, look for overlap, clipping, text < 30 px, anything below y = 1110, idle stretches, rule violations; fix; typecheck only their own files.
- **Then integrate:** whole-project `npm run typecheck`, one bundle, 3 frames per beat across the episode (`scripts/sample-frames.mjs`), review all on contact sheets, list rough spots.
- **Adapting the guide for Ep2:** replace `ep1-grow-dont-build` paths, `Scene<X>` letters and the scene/beat map, the "what changed" and per-scene sections, and the story facts. The look and kit rules carry over unchanged.

## 8. Audio (added alongside Ep1) **(not verified)**

These files exist in the project but were not written or run in the Ep1 build described above. I read them, not run them.

- `scripts/audio/setup.ps1` (venv + offline Kokoro model from GitHub releases, because Hugging Face is blocked), `narrate.py` (one WAV per beat from `narration.ts`, re-rendered faster if a clip overruns its slot; writes `audio.ts` with clip lengths), `music.py` (synthesised ambient loop to `public/shared/ambient-loop.wav`). npm scripts: `audio:setup`, `audio:ep1`, `audio:ep1-cut`, `audio:music`.
- `soundtrack.tsx`: plays each narration clip at its beat's frame and ducks the music under the voice, with fades at the ends. Used by both `Ep1` and `Ep1Cut`.
- For Ep2: `narrate.py` takes `--episode-dir` and `--public-dir`, so it should work unchanged once Ep2 has a `narration.ts`; Ep2 also needs its own `audio.ts` generated and a soundtrack wired into its `index.tsx`.

## 9. Environment gotchas

- **Remotion's own browser download is blocked** on this network (certificate error). `remotion.config.ts` points at the installed Chrome. Image generation for checks: `npx remotion still ... --browser-executable=...`.
- **Hugging Face is blocked** (hence the GitHub-hosted TTS model).
- **The edit tool can't overwrite an existing file** with `create`. Delete first, or edit in place. A create right after a delete can race; re-check the file exists.
- **Viewing images has a budget** (≈50 per session): always stitch contact sheets and view those.
- **`npx skills add` failed** on a git setting; skills were installed by cloning and copying the folder after reading it (including any scripts) first.
- **Code indentation in SVG text collapses**; `CodeCard` now sets `xml:space="preserve"`.
- Python image tools available: numpy and PIL only (no OpenCV/scipy). Cut-outs from photos looked poor; avoid.
- Screenshots of HTML via headless Chrome need `--user-data-dir` and `--virtual-time-budget`.

## 10. Checklist: starting Episode 2

State today: `ep2-five-conditions/` has `article.md` (≈2,800 words, title "Roots Before Leaves"), `facts.md`, and a placeholder `index.tsx`. Eps 3–6 also have articles and facts.

1. **Read Ep2's article** against Ep1's end: Ep1's closing questions and Part 2 teaser ("what a system needs before it can grow at all, and why the first thing it grows shouldn't be a feature") must be answered first. Check its setups/payoffs table lists what it pays from Ep1 (the record of what's true; the plant and the light; "the ruler is never finished").
2. **Check the example** with the Ep1 lesson: is every failure one an engineer would not dismiss ("just lock it")? Ep2's opener (feed goes quiet and the ruler has nothing to hold against) is deterministic and outside the agent's reach; the fix "connect everything" then needs to fail for a reason of its own.
3. **Update `facts.md`**: sources, invented details, "do not state".
4. **Make `build_script.py`** from the beat list; run the checker; aim for ≤ 7 minutes. Generate `script.md` and `narration.ts`; set `SCENE_DEFS` in a new `timing.ts` (copy Ep1's; the functions are generic apart from the scene ids).
5. **Decide the cut** (60–90 s) and write `cut.tsx` beats.
6. **Kit work before fan-out:** decide which new drawings Ep2 needs more than once (sensor/feed icons, an energy/budget gauge, a "senses" diagram) and add them to the kit so scenes match. Do the open kit requests in section 6.
7. **Adapt `docs/scene-build-guide.md`** and fan out one agent per scene; review with contact sheets; integrate; typecheck; sample frames.
8. **Audio:** run `npm run audio:setup` once, then `narrate.py --episode-dir src/episodes/ep2-five-conditions --public-dir ep2`; wire `Soundtrack`.
9. **Housekeeping:** keep one copy of each document per episode (article, facts, script); delete drafts; clear `out/` scratch images; remove unused packages and skills.

## 11. Open items and rough spots left from Ep1

- Scenes G and I show more than four labels at once while the ruler is up; scene H's report card covers part of the window; scene I's "WHAT SHOULD IT GROW TOWARD?" label sits close to the window; scene A has a short empty paper gap between beats 5 and 6; scene B's loop arrow touches the code window.
- Several scenes have a few seconds where only the plant sways.
- `billing.py` contents and some surrounding code lines are invented; the tax line in scene D is invented too.
- Neither video has been watched end to end by the builder; pacing against real audio is unchecked.
- `build_script.py` and the `narration.ts` regeneration snippet are Ep1-specific; consider moving the snippet into the script so one command regenerates both.

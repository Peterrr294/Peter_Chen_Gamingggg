# LAB-01C First-Time User Test Protocol

- **Date:** 2026-11-17.
- **Purpose:** find out whether first-time visitors discover *why the same bridge serves some trips and not others* in LAB-01B, not only whether they can operate it.
- **Object tested:** the LAB-01B page as verified (15 / 15), unchanged during the sessions. See [LAB-01B-INTERACTIVE-EXPERIMENT.md](./LAB-01B-INTERACTIVE-EXPERIMENT.md).
- **Recording sheet:** [LAB-01C-OBSERVATION-TEMPLATE.md](./LAB-01C-OBSERVATION-TEMPLATE.md).
- **Status:** protocol only. No session has been run; no results exist yet.
- **Scope of the evidence:** three people show where the prototype works or breaks for *these* visitors. They do not establish general or statistical findings.

## 1. What the Test Examines

| Dimension | Question | Examined through |
| --- | --- | --- |
| **Comprehension** | Can visitors explain why the crossing advantage changes with the destination? | Their own spatial explanations in tasks A–C and the debrief |
| **Interaction** | Can visitors use the interface without detailed instructions? | Time to first meaningful interaction; hints needed per task |
| **Engagement** | Do visitors investigate further spatial relationships on their own? | Unprompted trips, switches and questions in the open-exploration phase |

The three dimensions are recorded and reported **separately**. They are never added into one score.

Specific topics covered: discoverability of origin / destination selection; understanding of P1 / P2 differences; reading the actual route geometry; understanding trips where neither new bridge is used; willingness to explore more destinations; awareness of what the model does not measure.

## 2. Participants and Setup

- **Participants:** 3 people who have not seen LAB-01B, the exhibition or the HYBRID sandbox, and have not been told about the research result. Record only an id (U1–U3) and, if offered, a one-word background (for example "architecture student", "non-designer"). No names or personal data.
- **Consent:** verbal consent to take notes. Screen recording only with explicit consent; no camera or audio required.
- **Machine:** desktop or laptop, Chrome, browser zoom 100 %, window 1920 × 1080 or 1440 × 900 (the two verified layouts). Mouse preferred (wheel zoom).
- **Start the page:** `npm run dev` → `http://localhost:<port>/experiments/urban-futures-lab/index.html`. Before each participant, **reload the page**. It stores no state, so a reload restores the start screen:
  - no destinations chosen;
  - crossing "None";
  - south bank "Mixed Use (as F)";
  - "What the nine trips show" closed.
- **Researcher:** one facilitator, who also takes notes; an optional second person takes notes only. The facilitator sits beside the participant, not in front of the screen.

## 3. Facilitator Rules

1. Read the scripts below word for word. Do not explain the research, the bridges or the result.
2. **Never** say or imply which bridge is better, that one exists, or that the answer depends on the destination.
3. Ask the participant to think aloud. Prompt only with neutral phrases: "What are you looking at?", "What are you thinking now?", "Go on."
4. If the participant asks a question about the content, answer "What do you think?" or "What would you look at to find out?", then record the question.
5. Help only through the hint ladder (section 6), and record every hint.
6. Stop the session at 5 minutes, even if tasks are incomplete; record where it stopped.

## 4. Session Plan (5 minutes)

| Time | Phase | What happens | Main dimension |
| --- | --- | --- | --- |
| 0:00–0:20 | Intro | Script 4.1 | — |
| 0:20–1:20 | First contact | Script 4.2; silent observation | Interaction |
| 1:20–3:20 | Tasks A, B, C | Scripts 4.3 (about 40 s each) | Comprehension, Interaction |
| 3:20–4:10 | Open exploration | Script 4.4; no prompts | Engagement |
| 4:10–5:00 | Debrief | Script 4.5 | Comprehension, limits |

### 4.1 Intro (read aloud)

> "This is a research prototype about a small part of a generated city. There are no right or wrong answers, and I am testing the prototype, not you. Please say aloud what you look at and what you think. I will mostly stay quiet."

### 4.2 First contact (read aloud, then stay silent for up to 60 s)

> "Take a moment to look around. Do whatever you would naturally do."

Record the first actions, and the time of the **first meaningful interaction**: a trip selected (one point on each bank, by button, map click or matrix cell), or a crossing switched. If nothing meaningful happens by 1:20, move on to task A (that counts as a hint at task A, level 1).

### 4.3 Tasks (read each aloud; the participant sets the trip)

Each task names the two points by their on-screen labels, which is enough to find them. If the participant cannot find them within about 15 s, use the hint ladder.

| Task | Trip (on-screen labels) | Script |
| --- | --- | --- |
| **A** | North · East → South · East | "Please look at the trip from **North · East** to **South · East**. Try the different options for crossing the canal. What do you notice? Why do you think it turns out that way?" |
| **B** | North · Centre → South · Centre | "Now the trip from **North · Centre** to **South · Centre**. Try the crossing options again. What do you notice? How does it compare with the trip before?" |
| **C** | North · West → South · Centre | "Now the trip from **North · West** to **South · Centre**. Try the crossing options. What do you notice here?" |

Follow-up, once per task and only if the participant gave no reason: "What on the map makes you say that?"

### 4.4 Open exploration (read aloud, then stay silent)

> "You have about a minute. Feel free to look at anything else, or tell me if you are done."

Do not suggest trips, controls or panels. Record everything chosen, opened or asked, and whether the participant stopped early.

### 4.5 Debrief (read aloud, in this order)

1. "In your own words, what did this prototype show you?"
2. "Was there anything you expected to see changing that did not change?"
3. "If someone had to decide where to build a crossing, what would they still need to know that this does not tell them?"
4. Only now, pointing at the "Not measured" box: "Had you noticed this box? Did you read it?"
5. "Was anything confusing or hard to find?"

## 5. Test Cases (verified LAB-01B states; south bank Mixed Use as F)

The facilitator keeps this table out of the participant's view. Values are road-network distances between the road access points of fixed anchors. They are **not** walking times and **not** observed travel behaviour.

| Case | Trip | None | P1 | P2 | Registered category | What an explanation can draw on, from the map |
| --- | --- | --- | --- | --- | --- | --- |
| **A** | N-E (2051.6, 1183.2) → S-E (2051.6, 1243.2) | 441.9 m | **83.2 m** | 167.6 m | P1 shorter | The P1 deck is 8.4 m from the straight trip line, P2's 47.4 m. The P2 route runs west along the quay to P2 and back. With no crossing the route goes round the inland end of K1. |
| **B** | N-C (1974.9, 1186.2) → S-C (1974.9, 1246.2) | 297.3 m | 198.5 m | **86.8 m** | P2 shorter | The P2 deck is 29.3 m from the trip line, P1's 85.1 m. The P1 route runs east along the quay to P1 and back. |
| **C** | N-W (1898.3, 1192.1) → S-C (1974.9, 1246.2) | 216.8 m | 216.8 m | 216.8 m | Neither added crossing used | All three routes are identical and coincide on the map (one line visible). They go round the inland end of K1. |

Source: [LAB-01A1-OD-DATASET.json](./LAB-01A1-OD-DATASET.json) (pairs N-E>S-E, N-C>S-C, N-W>S-C), as shown and verified in LAB-01B (V2, V3).

**Known risks to watch (from the LAB-01B limitations):**

- **Visible answers:** the matrix labels each cell ("P1 shorter by 84.4 m"). A participant can read the answer without understanding it. Comprehension is therefore judged on the *spatial reason given*, not on naming the shorter bridge.
- **Coinciding routes in case C:** the three routes overlap, so only one line is visible. Watch whether the participant concludes "nothing changes" or thinks the map failed to update.
- **Access versus network distance:** the dashed access line and its "access … m" label may be read as part of the route.
- **Similar categories:** "no meaningful difference" and "neither added crossing used" may be confused.
- **Text density:** the matrix and the right panel are text-heavy.
- **Geometric change:** P1's change (≤ 1 m) is visible only when zoomed in; noticing it is not expected.

## 6. Hint Ladder (record the highest level used per task)

| Level | Use when | What the facilitator says or does |
| --- | --- | --- |
| 0 | — | No help |
| 1 | Stuck for about 15 s | "Where on the screen could you choose that?" |
| 2 | Still stuck after about 10 s more | Point at the relevant panel (the destination buttons, the crossing buttons or the map points), without speaking |
| 3 | Still stuck | Do the step for them ("I'll select it for you"), then continue the task |

Hints concern **operation only**. Never hint at the content ("look at where the bridge is").

## 7. Evaluation Criteria (each dimension separately)

### 7.1 Comprehension: explanation level per task (code after the session, from the notes)

| Level | Description | Example of what a participant might say (illustrative, not a result) |
| --- | --- | --- |
| C0 | No explanation, or an incorrect one | "It is random." |
| C1 | Names the difference, without a spatial reason | "This one is shorter." |
| C2 | Gives a spatial reason tied to the map | "The other route has to go along the canal to reach its bridge." |
| C3 | Generalises across trips | "Which bridge helps depends on where you start and end." |

For case C, code separately whether the participant understood that **no added bridge is on the route** (yes / partly / no).

**Comprehension reading (heuristic, not statistics):**
- *Succeeds* if at least 2 of 3 participants reach C2 on both A and B, and at least one reaches C3 at any point.
- *Fails* if at most 1 of 3 reaches C2 on A or B.
- Otherwise *mixed*.

### 7.2 Interaction

Record per participant:
- time to the first meaningful interaction;
- the highest hint level per task;
- any action that went wrong, for example clicking a matrix cell expecting something else, or reading the access line as the route.

**Interaction reading (heuristic):**
- *Succeeds* if every participant makes a meaningful interaction without hints within 60 s, and needs no hint above level 1 in any task.
- *Fails* if any participant needs level 3 in any task, or 2 of 3 need level 2.
- Otherwise *mixed*.

### 7.3 Engagement

Record in the open-exploration phase:
- additional trips chosen;
- crossings switched;
- panels opened (matrix use, the findings section, the program toggle, zoom or pan);
- unprompted questions about the city;
- whether the participant stopped early.

**Engagement reading (heuristic):**
- *Strong* if at least 2 of 3 choose at least two further trips on their own *and* say something comparative about them.
- *Weak* if at most 1 of 3 explores beyond the tasks.
- Otherwise *mixed*.

### 7.4 Awareness of limits

Note whether each participant, **before** debrief question 4, mentions anything the model does not measure (walking, behaviour, equity, cost, boats, waterfront activity, or similar). Also note whether they had read the "Not measured" box.

## 8. How the Results Should Inform LAB-02

Apply the outcomes of each dimension separately, in this order of priority:

| Outcome | Recommendation for LAB-02 |
| --- | --- |
| Interaction fails | Reduce UI ambiguity first (how trips are chosen, the access line versus the route, matrix wording). Re-test before any new content. |
| Comprehension fails (interaction works) | Improve map clarity, route highlighting and spatial explanation. For example, make the detour along the quay explicit, distinguish coinciding routes in case C, and separate access from the network route. No new urban content until comprehension succeeds. |
| Comprehension succeeds, engagement weak | Do **not** add visual decoration. Build a deeper design-decision loop: let the visitor make a real choice whose consequence they then discover, still on recorded or verified geometry. |
| Comprehension and engagement succeed | LAB-02 can extend the question to a new verified relationship (for example a second design variable) using the same method: experiment first, interface second. |
| Limits not noticed by anyone | Move the "Not measured" information to the point of use, next to the numbers, in any LAB-02 design. |

Report every recommendation as "observed in x of 3 sessions", with the notes that support it.

## 9. Not in Scope

- No change to LAB-01B, the HYBRID sandbox, the exhibition, generators or evidence during or because of the sessions (changes come only after the findings are reviewed).
- No simulated participants and no invented feedback; this document contains no results.
- No LAB-02 work.

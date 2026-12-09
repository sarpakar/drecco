# Target Draft — Territory: maintenance

Release: 2026-12-08. Author/team: Zonghao Xu. Entry: iframe.html.
Open directly in a modern browser, or serve as static files. No installation,
backend, account, network fetch, CDN, sound or keyboard listener. Source
JavaScript and CSS are readable inline in iframe.html; this is built output.

Files: index.md (website metadata and rules), iframe.html (game and source),
thumbnail.png (4:3 diagram), README.markdown (this documentation).
The website supplies its popup control. No Fullscreen API is used.
Responsive CSS centers the board at desktop sizes and stacks at narrow widths;
long collections, formulas and history scroll internally. No iframe sandbox
permissions, persistent storage or cross-frame communication are required.

## TerritoryDraft functions

| Function | Inputs | Output/purpose | Side effects |
|---|---|---|---|
| initial | ranks/cards, target, options | Immutable initial square-board match; rejects Aces/invalid modes | Throws on invalid inputs |
| grid | size,target,min,max,options,RNG | Public random layout and match, default 8/200/2/10 | Consumes RNG |
| available | state | Untaken card objects | None |
| neighbors | state,cell ID | Eight-neighbor IDs within board | None |
| frontier | state,player | Untaken cells next to any owned cell | None |
| legal | state,player | Frontier, or all remaining cells if no frontier | None |
| restarting | state,player | Whether a nonempty territory needs a new area | None |
| scoreCards | cards,target,pair IDs | Total,expression,distance; all cards counted once | Throws for incomplete, duplicate or unowned pair |
| best | state,player | Score of the submitted expression, not a replacement pairing | None |
| possiblePairs | cards | Zero-pair and distinct value-pair candidates | None |
| actions | state | Legal picks plus Pass; empty if finished | None |
| act | state,action | New match, scoring, log and end checks; preserves input | Throws on illegal action |
| rematch | state | Fresh match preserving actual layout/rules | None |
| choose | state,budget milliseconds | Heuristic legal action and pair; search statistics | Reads clock; budget is approximate |
| workerSource | none | Standalone Blob Worker source | Returns text; no network imports |

TargetDraft is the shared arithmetic library bundled before TerritoryDraft.
Territory uses its card initialization, available-card lookup and single-pair
solver for the optional Easy mode and computer. Legacy shared functions do
not enable Freeze/Ban/Thaw in this entry. No legacy game UI is shipped.

The computer scores distance advantage and frontier size, considers a reply,
and handles P2's extra opening move as the same player's next action. It
checks terminal wins first. A timed-out search returns a completed fallback;
no claim of optimality or certified balance is made.

## UI functions

| Function | Inputs | Output/purpose | Side effects |
|---|---|---|---|
| draftCards / draftScore | current UI state | Owned plus pending card; preview expression | Reads state; invalid pair can throw |
| render | current UI state | Board, both scores, composer, controls, history | Replaces DOM contents and handlers |
| resetDraft | none | Reset preview to current player's submitted pair | Mutates selected/draftPair |
| reset | new state,mode | New game and UI | Cancels old AI, clears undo, renders/schedules |
| perform | pick/pass action | Validated next state, or error notice | Pushes undo, updates DOM, schedules AI |
| schedule | none | Computer action if needed | Creates/terminates Blob Worker or bounded timer fallback |
| cancel | none | Invalidate outstanding results | Increments epoch, terminates Worker, revokes Blob URL |

Buttons select/confirm cards, edit pair membership, clear to addition, Pass,
undo, rematch or validate settings. There is no free pair-change win: new
expressions are evaluated for victory only when Take/Pass commits the turn.

## Validation scope

Rule and generated-HTML DOM checks cover edge/restart rules, manual pairing,
Pass, extra opening action, immutable states, rematch, offline Worker payload,
computer replies and stale-result cancellation. Release validation also checks
the extracted ZIP, front matter, resource paths and shipped entry.
These checks do not replace a rendered browser/production-site acceptance test.
The current Territory release has not had a fresh rendered-browser visual
check; earlier Basic-version screenshots are not evidence for this version.
The maintainer should check the 1280×960 iframe and popup when integrating.

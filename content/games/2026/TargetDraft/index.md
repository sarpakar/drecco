+++
title="Target Draft — Territory"

[extra]
team="Zonghao Xu"
thumbnail="thumbnail.png"
+++

Two players claim numbers from a public grid, expand their territories, and
choose an arithmetic expression to reach a shared target.

## Rules

1. Default: an 8×8 board, numbers 2–10, target 200. All numbers and both
   collections are visible. The random layout is fixed before the first move.
2. Choose any first card. Afterwards, choose a remaining card next to ANY
   cell in your own territory, including diagonals. Taken cells stay marked
   as territory. If none of your territory touches a remaining card, start
   a new area anywhere. Opponent-owned cells cannot be taken.
3. Every collected number counts. Choose zero or ONE pair of cards to
   multiply and add all other cards. For example, 2×3 + 4 = 10. No chained
   products or second pair. You may change the pair on your own turn.
4. Select a board card, choose your two multiplication cards in Your
   arithmetic (or Addition only), then confirm Take selected card. Pair
   changes are committed with Take or Pass. One selected multiplication
   card is incomplete and cannot be submitted.
5. Reach the target exactly to win immediately. Overshooting is allowed.
   Either player may Pass. Consecutive Pass actions by different players
   end the game; compare absolute distance to the target, with ties drawn.
   Taking a card resets the Pass sequence. Exhaustion uses the same comparison.
6. Default opening: P1, P2, P2, then P1, P2, P1, P2… . This gives P2 one
   extra opening move; it is not a guarantee of balanced play. Two Pass
   actions by the same player during that opening do not end the game.

## Settings and controls

Default mode is local two-player. Setup / New game also offers a computer
opponent in either seat, 8×8 or 10×10, target 2–200, a number range within
2–10, ordinary alternating turns, and an optional automatic-pair Easy mode.
The normal mode asks the player to choose their pair. There are no hints,
freezing, bans, hidden hands or betting.

Undo turn restores the previous human decision and any computer responses;
in local mode it undoes one action. Play again keeps the same board and
settings. Start match creates a new public layout.

The computer uses a bounded heuristic search, not guaranteed optimal play.
Opening fairness has not been established. Eight-neighbor adjacency,
one-time opening compensation and equal-distance draws are explicit design
conventions used to complete the classroom discussion.

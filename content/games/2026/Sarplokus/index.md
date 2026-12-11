+++
title="Sarplokus"

[extra]
team="Sarp Akar"
thumbnail="thumbnail.png"
+++

# Overview

Sarplokus is a two-player game played with polyomino pieces on a square board. Ember (orange) and Tide (teal) each own the same set of 21 pieces: every shape that can be made from 1 to 5 squares. Players take turns placing one piece at a time. Your pieces may touch each other **only at the corners**. Every square you cover is worth 1 point, and a gem adds its number on top. Nothing else scores.

You can play against another person on the same screen or against the computer (Easy, Medium or Hard), or watch two computer players.

# Rules

**Board.** The board is N × N (10, 12, 14 or 16). Each map is generated from a seed and is symmetric under a 180° rotation, so both players face the same terrain:

- **Rocks** (hatched squares) cannot be covered.
- **Gems** (gold diamonds marked 2 or 3) score their number, on top of the square itself, for whoever covers them.
- **Home squares** (the coloured rings) are the two starting points.

**Placement.** Ember moves first, then players alternate.

1. Your first piece must cover your home square.
2. Every later piece must touch at least one of your own pieces **corner-to-corner**.
3. A piece may **never share an edge** with another piece of your own colour. It *may* touch the opponent's pieces in any way.
4. Pieces may not overlap other pieces or rocks. Any rotation or reflection is allowed.

**End of game.** If you have no legal placement, you are out and your opponent keeps playing. You may also choose to stop placing. The game ends when both players are out.

# Scoring

| Source | Points |
|---|---|
| Each square covered by your pieces | +1 |
| Each gem you cover, marked n | +n more (so a gem square is worth n + 1 in total) |

That is the whole scoring rule: there is no territory, no bonus for placing every piece, and no second-player compensation. The highest score wins, and equal scores are a draw.

# Controls

- Click a piece in the tray, then hover the board to preview it. The preview is red when illegal, with the reason shown.
- **R** / right-click / mouse wheel: rotate. **E**: rotate the other way. **F**: flip.
- **U**: undo (back to your previous turn). **H**: show/hide anchor hints. **Esc**: deselect.
- On a touch screen, tap once to preview and tap the same square again to place.

# Strategy notes

This game was designed for heuristic problem solving. Several pressures pull against each other:

- **Big pieces early.** Pentominoes are the hardest to fit late in the game.
- **Corner anchors are mobility.** Every empty square diagonal to your pieces is a future move. Blocking your opponent's anchors is often worth more than covering squares.
- **Gems are worth a detour.** A gem marked 3 turns one square into 4 points, almost as much as a whole pentomino.

The computer players use these ideas. **Medium** evaluates every legal move one ply deep with a heuristic: score difference, the difference in corner anchors, and a Voronoi-style count of empty squares each player can reach first. **Hard** weights corner anchors more heavily and searches three moves deep: for each of its best candidate moves it takes the opponent's most damaging replies, then its own best follow-up to each, and keeps the candidate whose worst case is best. In testing on the 14 × 14 board, Hard beat Medium in 82 of 100 games and Medium beat Easy in 98 of 100.

# Bot API

The page exposes a small JavaScript API, so you can write a bot and run it from the browser console against the game (it plays for whichever seat is set to Human):

```js
Sarplokus.getState()    // board (0 empty, 1 Ember, 2 Tide, 3 rock), gems, remaining pieces, scores, turn, ...
Sarplokus.legalMoves()  // [{piece, transform, row, col, cells}, ...] for the player to move
Sarplokus.play({piece: "X", transform: 0, row: 8, col: 3})
Sarplokus.shape("L", 5) // the cells of piece L under transform 5
```

`transform` is 0 to 7: `t % 4` clockwise quarter-turns, with a left-right mirror applied first when `t >= 4`. `row`/`col` give the top-left of the transformed shape's bounding box.

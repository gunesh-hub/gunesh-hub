# Verification guide

Run npm ci, npm run check, npm test and npm run build. Tests run with Node’s built-in test runner and tsx. Stockfish integration tests launch the real WASM engines from the installed package in separate child processes. They need no engine API or remote chess service.

## Automated coverage

- Opening perft count at depth 3 is 8,902. Validate board setup, kings, castling and en passant.
- Exercise knight underpromotion, insufficient material, checkmate, stalemate, threefold repetition and the 50-move rule.
- Round-trip normal and Black-to-move PGN. Test preservation of an earlier branch.
- Reject an illegal calculated continuation. Require both full and quick Stockfish to find Qh4 mate after 1. f3 e5 2. g4. Confirm three different legal candidate lines and negative mate from White’s perspective.
- Interrupt an active search with another position. Confirm legal low-skill play.
- Verify central pawn coverage, changed bishop lines, knight attacks, a small equivalent score change, missed mate, a real one-move threat and its defense.

## Manual acceptance checks

1. Play e4 by clicking e2 and e4. Refresh and check that e4 and Black to move survive. Drag the e7 pawn to e5. Confirm the two moves in Moves.
2. Analyze the starting board. Verify the engine switches from Lite to Full, returns a depth, and offers separate lines. Do not hard-code an opening move. PV ordering can vary with CPU time and engine build.
3. Select Lines, preview a candidate, step twice, and exit. Confirm that the game is unchanged. Try a different move and use the explicit play action to commit it.
4. Import 1. f3 e5 2. g4 and verify Black has Qh4# and the mate score favors Black. Import 1. e4 e5 2. Bc4 Nc6 3. Qh5 and check the warning about Qxf7#.
5. Play a practice game at Easy. Confirm legal opponent play, move feedback and history. Test review and its graph. Check both desktop and narrow screen controls.
6. For promotion try the FEN 4k3/P7/8/8/8/8/8/4K3 w - - 0 1 and choose a knight. The game should draw by insufficient material.
7. If the browser lacks its built-in model, Guided lesson should show an engine-based lesson. No key or remote request is required.

## Interpretation and limits

The review pass uses full skill on the Lite network up to depth 14 for about 220 ms per position. Per-move feedback uses up to 350 ms per position. A matching first move is Best. Other labels compare White-centered evaluations in the mover’s direction, with a bounded change using tanh(cp / 400). Changes of 0.14, 0.32 and 0.65 trigger Inaccuracy, Mistake and Blunder. Losing a forced mate or allowing one can increase severity. Small losses of 20 centipawns or less can be Excellent. Winning chances are flagged by a missed mate or a significant swing from a position evaluated at least 1.70 for the mover. These are local heuristics. They can change at higher depth and are not Chess.com’s scoring system.

The game follows chess.js draw conventions, treating threefold repetition and the 50-move threshold as draws automatically. Setup validates common illegal positions and material constraints. It does not prove that every composed position has a legal history. Opening names use exact SAN prefixes from the included data. Transpositions can be unnamed. Coaching identifies supported patterns and visible consequences. It cannot prove every strategic motive or recognize every named motif. No finite engine search guarantees the unique optimal move in all positions.

## Grandmaster and installation

Test the preference migration, saved coaching level, both score perspectives, mate handling, legal reply counts, manifest and icon dimensions. Use Best moves to disable and restore quick search. Confirm the selected level persists across reload. In Play, turn automatic recommendations on explicitly. Confirm that Install app provides browser instructions if the native prompt is unavailable.

## Photo scanner

The photo tests use synthetic grayscale boards rendered with the bundled Merida and Classic SVG sets. They cover a highlighted starting board, an offset broadcast graphic, a tilted Black-side view, noise, blank input, invalid turns, missing kings and optional rights. On a phone, check camera capture and photo selection, drag the crop corners, rescan and fix a piece. On desktop try pasting a screenshot. Choose Photo → Try a sample board → White → Analyze position. Verify the mate in one Qxf7#, then return to the earlier game in Saved games.

## Completed game sync

The connection tests use fictional players and mock archive data to verify player parsing, result perspective, standard-game filtering, serial archive access, chronological ordering, duplicate handling, caching and error recovery. To verify in a browser, connect a public profile with completed games. Compare the latest result and move list against the original. Select one game as each color, check the bottom side and review labels, reload, then use Review latest. A manual refresh should preserve the board. Disconnecting should keep previously opened games and remove the synced list.

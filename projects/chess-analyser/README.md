# Chess Master · Chess analyser

Replay a finished game, find where the evaluation changed and test another move without losing the original line. Stockfish 19 runs in the browser. The board, saved games and analysis history stay in local browser storage.

**React · TypeScript · Vite · chess.js · Stockfish.js**

- **Review a game** from a PGN or your public Chess.com archive. Jump to a turning point on the evaluation graph.
- **Analyse a position** from a FEN, a manually arranged board or a photo of a 2D diagram. Review the recognised pieces before starting the engine.
- **Explore alternatives** with candidate lines and move explanations, then return to the original position.
- **Practise** against six engine levels or play with a second person on the same device.

## Run locally

Install [Node.js](https://nodejs.org/) 22.12 or newer with npm. From a terminal, run the following commands.

```sh
git clone https://github.com/gunesh-hub/gunesh-hub.git
cd gunesh-hub/projects/chess-analyser
npm ci
npm run dev
```

You can also [download the repository ZIP](https://github.com/gunesh-hub/gunesh-hub/archive/refs/heads/main.zip), extract it and run the last two commands in `projects/chess-analyser`.

Open the local address shown by Vite. Keep the terminal running while you play. Press Ctrl+C to stop. The first installation downloads both Stockfish networks. No paid API, account or key is required.

## Try a four-move game

Select **Import** and paste the [sample PGN](examples/scholars-mate.pgn) or the moves below.

```text
1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0
```

Go back one move. Why can the black king not capture the queen on f7? Look at the bishop on c4. Step back again and use **What if?** to try **3...g6** instead of **3...Nf6**. Compare the two positions in **Game review** or **Analysis**.

## Test and build

```sh
npm test
npm run build
npm run preview
```

See [TESTING.md](TESTING.md) for the engine tests, scanner checks and scoring limits. The build type-checks the app and generates a static `dist/` directory including the engine assets, credits and source download. Host that directory at the root of a web origin with HTTPS or localhost. The app uses root-relative paths and same-origin workers. Opening `index.html` directly from disk will not start the app.

## Install as an app

After starting the local server, open the board in Chrome. Select Install app under the board or open the Chrome menu, choose Cast, save and share, then Install page as app. On iPhone use Safari’s Share menu and Add to Home Screen. Turn on Open as Web App. The hosted version requires connectivity at launch. Browser storage is specific to the device, browser profile and site address. Export PGN before switching hosts.

Grandmaster is the default coaching level. It compares engine lines in centipawns from the mover’s perspective, counts legal forcing replies and inspects material and vulnerable squares. The analysis engine runs at maximum skill independently of coaching style. Automatic Best moves is on for new Analysis boards and optional for Play. The switch controls automatic recommendations independently in each mode. Analyze position requests a one-time search even with automatic recommendations disabled. Move arrows have a separate eye button.

## First session

1. Try a move by clicking two squares or dragging a piece. Select **Import** to paste a FEN or a completed PGN. **Set up** lets you place pieces manually. A FEN can specify en passant rights, half-move clock and move number.
2. Automatic previews use Stockfish 19 Lite at skill 20. Select **Analyze position** for the full network. The initial full engine transfer is approximately 95 MiB. Use the settings icon to adjust the time, depth ceiling and 3 to 5 candidate lines. The first search limit reached ends the search. The returned depth is shown. Longer searches can change the result.
3. The score is always from White’s perspective. Positive favors White. A mate score is distinct from a pawn-unit score. W/D/L is Stockfish’s model estimate for engine play, separate from the evaluation. It is not a prediction of your personal results.
4. Read **Why this move?** and **Best response**, then choose **Explore**. Step through the continuation. The coach checks board changes, threats, exchanges and the actual variation. A computed best response is a strong continuation, not a forecast of what a person will choose.
5. Select **What if?** and play a candidate on the board. The game stays put until you select **Play move** or **Play line**. Use **Lines** for candidate scores and the variation tree. Both the quick engine and deep engine are available while exploring. For a close comparison use the same limits and engine on both positions. Use **Back to game** to leave the experiment.
6. Use **Play** for a practice opponent or two people at the same device. The six difficulty settings control engine skill. They have no calibrated human ratings. Choose your preferred explanation level independently of opponent strength.
7. **Game review** runs a short pass over the entire main line. Select the graph or a move to revisit it. Choose **Study before** to analyze the earlier position. The Moves tab lists game moves and displaced branches when you play a different continuation.
8. Use the profile button to reopen a saved game or a position from analysis history. The current game, cursor, preferences, up to 25 other games and 30 recent explicit analysis positions use this browser’s local storage. Review data is cached by game. Changing browser, device, site origin or clearing storage can remove access. Use **Export** to back up your main line in PGN. FEN exports just the displayed board. PGN imports read the main line only.

### Coaching for beginners

Before moving, look for an immediate check, an undefended target and the opponent’s best reply. In the opening, compare central control, development and king safety. For a mistake, return to the prior position, pick a different move, and verify it with What if. Learning sources and attribution appear in public/credits.txt.

Under **Threats & lesson**, **Guided lesson** uses the browser’s optional built-in LanguageModel API to select a question and put verified evidence in focus. The app validates the selected indices and assembles text from the position. Browser and hardware support varies. A model download may be requested. The default teaching explanations work independently. **Copy for ChatGPT** prepares a prompt containing the FEN and computed lines. Paste it manually into a chat if you want a longer conversation. No Chess Master code sends your position to an external AI service.

Use for practice, study, and post-game review. Chess.com restricts outside assistance in ongoing games against people. See https://www.chess.com/legal/fair-play.

### Keyboard

Left and Right step through the history or experiment. Home and End jump to either end. F flips the board, A analyzes, and Escape leaves the experiment or closes a dialog. Use Tab and Enter to operate controls or select a square.

## Project structure

| Path | Purpose |
| --- | --- |
| src/main.tsx | Game, analysis and experiment orchestration, history and navigation |
| src/Board.tsx | Responsive chessboard, click and drag handling, promotion, evaluation and arrows |
| src/game.ts | Rule checks, FEN and PGN, positions, saved continuations |
| src/engine.ts | UCI protocol, validated principal variations, depth tracking, cancellation and score conventions |
| src/coach.ts | Evidence, threats, optional guided lesson, move assessment |
| src/grandmaster.ts, src/GrandmasterPanel.tsx | Candidate comparisons and calculation checks |
| src/InstallApp.tsx, public/manifest.webmanifest | Installation and standalone display |
| src/Panel.tsx | Coaching, alternative lines, variations and moves |
| src/Review.tsx | Game analysis, turning points and graph |
| src/Dialogs.tsx | Practice, import and export, setup, opening explorer, settings and saved games |
| src/ConnectedGames.tsx, src/chesscom.ts | Completed-game archive, filters and review |
| src/PhotoImport.tsx, src/vision.ts, src/scanner.worker.ts | Image import and board recognition |
| scanner, public/vision.bin | Optional model training scripts and bundled weights |
| src/settings.ts, src/style.css | Preferences, sound, layout and themes |
| data | Lichess opening data in five ECO groups |
| public | Piece SVGs, loader and credits |
| vite.config.ts | Local networks, generated opening index, license notices and source archive |
| tests | Rules, coaching and real Stockfish protocol tests |

The application is GPL v3. Third-party code and assets retain their licenses. See [LICENSE](LICENSE) and [the third-party credits](public/credits.txt). The build regenerates the bundled assets from package-lock.json and the included data. Copies of the upstream source for the pinned Stockfish.js release are linked in the credits.

## Photo import

Choose Photo below the board. Take a photo on mobile, select an image, paste an image from the clipboard or drop a screenshot. The scanner is designed for flat, upright 2D diagrams, including televised graphics. Include every square. Avoid glare, excessive tilt, strong blur, arrows, and obstructed pieces. It does not reconstruct physical 3D chess sets.

Compare the result with the original. If needed, drag the green corner handles and scan again. Verify the bottom color separately from the player to move. Amber marks indicate lower confidence. Check all pieces and correct errors with the palette or eraser. Castling and en passant are off by default except for castling in the starting layout. Set them from known game history. Previous moves, counters and repetition history cannot be inferred. Confirming with Analyze position saves the old game, loads a new analysis board and starts one deep search, even if automatic best moves are off.

The browser decodes the image in memory. A web worker identifies the grid and runs a compact local classifier. The scanner downloads its weights from the same site and never sends the image for processing. The app stores the game position, never the photo. Source assets and design credits appear in public/credits.txt. To retrain the classifier, use an isolated Python environment with CPU PyTorch, NumPy, CairoSVG and opencv-python-headless. In the scanner directory run python get.py and python train.py, then copy model.bin to public/vision.bin. Retraining is optional.

## Chess.com connection

Open Chess.com in the top navigation and enter your public username or profile link. No Chess.com password, cookie, or key is used. Each browser stores its own choice. A shortcut ending in #connect=USERNAME opens the games panel and connects an unconfigured browser. It leaves an existing connection intact.

The browser fetches the public archive index and the newest available month in sequence. It checks for finished games when the app opens and about every five minutes while visible. Results can lag behind Chess.com. Select Refresh to check again. Use the format filters and Show more games to browse, then load older months as needed. Only standard games with completed results and moves are included. The latest result is visible above the board. Refreshes never change the position you are studying.

Choose Review latest or select a game. The board shows your pieces at the bottom. Stockfish evaluates each position locally. The grade totals, turning point and My mistakes refer to your moves. Study before a move to try alternatives or request a deeper analysis. The rating in the profile is from the most recent imported game.

Up to 25 recent games are cached on the device. Disconnect clears the connection and synced list. Games you opened stay in the current board and saved games. Public archive requests go directly to api.chess.com with credentials omitted. Chess Master is independent and is not affiliated with Chess.com. It provides no in-game assistance or move submission on Chess.com.

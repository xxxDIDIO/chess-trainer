import { createRequire } from "node:module";
import { Chess } from "chess.js";

const require = createRequire(import.meta.url);
const stockfish = require("stockfish");

const fen = "8/8/8/4k3/Q7/2K5/8/8 w - - 0 1";
const chess = new Chess(fen);
if (chess.isGameOver() || chess.isCheck()) {
  console.error("fixture position is not a playable KQ vs K");
  process.exit(1);
}

const engine = stockfish("lite-single", (line) => {
  const text = String(line).trim();
  if (!text.startsWith("bestmove")) return;
  const move = text.split(/\s+/)[1];
  if (!move || move === "(none)") {
    console.error("engine returned no move");
    process.exit(1);
  }
  try {
    chess.move({
      from: move.slice(0, 2),
      to: move.slice(2, 4),
      promotion: move[4],
    });
  } catch (error) {
    console.error("illegal engine move", move, error);
    process.exit(1);
  }
  console.log("stockfish ok", move, chess.fen());
  engine.terminate();
  process.exit(0);
});

engine.processCommand("uci");
engine.processCommand(`position fen ${fen}`);
engine.processCommand("go depth 6");

setTimeout(() => {
  console.error("stockfish timed out");
  process.exit(1);
}, 25000);

import { useMemo, useState } from "react";
import { boardFiles, boardRanks, boardSquares, knightAttacks, randomSquare, VISION_ABOUT } from "../lib/vision";
import { ExplainCard } from "../components/ExplainCard";

export function VisionPage() {
  const [mode, setMode] = useState<"name" | "knight">("name");
  const [side, setSide] = useState<"w" | "b">("w");
  const [target, setTarget] = useState(() => randomSquare());
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState("Найди эту клетку на доске.");
  const attacks = useMemo(() => knightAttacks(target), [target]);
  const squares = boardSquares(side);

  function next(nextMode = mode) {
    setTarget(randomSquare());
    setPicked([]);
    setNote(nextMode === "name" ? "Найди эту клетку на доске." : "Отметь все клетки, которые бьёт конь.");
  }

  function click(square: string) {
    if (mode === "name") {
      setNote(square === target ? "Верно." : `Это ${square}, а нужна ${target}.`);
      if (square === target) window.setTimeout(next, 500);
      return;
    }
    const nextPicked = picked.includes(square) ? picked.filter((item) => item !== square) : [...picked, square];
    setPicked(nextPicked);
    const same = nextPicked.length === attacks.length && nextPicked.every((item) => attacks.includes(item));
    if (same) {
      setNote("Все поля коня найдены.");
      window.setTimeout(next, 600);
    }
  }

  return (
    <main className="page">
      <h1>Зрение доски</h1>
      <div className="chips">
        <button type="button" className={mode === "name" ? "active" : ""} onClick={() => { setMode("name"); next("name"); }}>Назови клетку</button>
        <button type="button" className={mode === "knight" ? "active" : ""} onClick={() => { setMode("knight"); next("knight"); }}>Куда бьёт конь</button>
      </div>
      <div className="chips" role="group" aria-label="Сторона">
        <button type="button" className={side === "w" ? "active" : ""} onClick={() => setSide("w")}>Белые</button>
        <button type="button" className={side === "b" ? "active" : ""} onClick={() => setSide("b")}>Чёрные</button>
      </div>
      <ExplainCard kind={VISION_ABOUT[mode].kind} title={VISION_ABOUT[mode].title} text={VISION_ABOUT[mode].text} moves={[target]} />
      <p className="lede">{mode === "name" ? `Где клетка ${target}?` : `Конь на ${target}. Отметь все его удары.`}</p>
      <div className="vision-frame">
        <div className="vision-ranks" aria-hidden="true">
          {boardRanks(side).map((rank) => <span key={rank}>{rank}</span>)}
        </div>
        <div>
          <div className="vision-grid">
            {squares.map((square) => (
              <button
                key={square}
                type="button"
                aria-label={square}
                className={picked.includes(square) ? "active" : ""}
                onClick={() => click(square)}
              >
                {mode === "knight" ? square : ""}
              </button>
            ))}
          </div>
          <div className="vision-files" aria-hidden="true">
            {boardFiles(side).map((file) => <span key={file}>{file}</span>)}
          </div>
        </div>
      </div>
      <p>{note}</p>
    </main>
  );
}

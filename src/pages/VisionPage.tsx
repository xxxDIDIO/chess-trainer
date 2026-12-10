import { useMemo, useState } from "react";
import { knightAttacks, randomSquare } from "../lib/vision";

const SQUARES = "abcdefgh".split("").flatMap((file) => [1, 2, 3, 4, 5, 6, 7, 8].map((rank) => `${file}${rank}`));

export function VisionPage() {
  const [mode, setMode] = useState<"name" | "knight">("name");
  const [target, setTarget] = useState(() => randomSquare());
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState("Нажми клетку, которую видишь в задании.");
  const attacks = useMemo(() => knightAttacks(target), [target]);

  function next() {
    setTarget(randomSquare());
    setPicked([]);
    setNote(mode === "name" ? "Как называется подсвеченная клетка? Нажми её." : "Отметь все клетки, которые бьёт конь.");
  }

  function click(square: string) {
    if (mode === "name") {
      setNote(square === target ? "Верно." : `Это ${target}, а не ${square}.`);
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
        <button type="button" className={mode === "name" ? "active" : ""} onClick={() => { setMode("name"); next(); }}>Назови клетку</button>
        <button type="button" className={mode === "knight" ? "active" : ""} onClick={() => { setMode("knight"); next(); }}>Куда бьёт конь</button>
      </div>
      <p className="lede">{mode === "name" ? `Где клетка ${target}?` : `Конь на ${target}. Отметь все его удары.`}</p>
      <div className="vision-grid">
        {SQUARES.map((square) => (
          <button key={square} type="button" className={picked.includes(square) ? "active" : ""} onClick={() => click(square)}>{mode === "name" ? "" : square}</button>
        ))}
      </div>
      <p>{note}</p>
    </main>
  );
}

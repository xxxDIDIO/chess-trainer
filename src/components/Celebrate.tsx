import { useEffect } from "react";
import { playSound } from "../lib/sounds";

const COLORS = ["#e11d48", "#f59e0b", "#22c55e", "#38bdf8", "#a78bfa", "#fb7185"];

export function Celebrate({
  title,
  text,
  strong,
  reduce,
  onClose,
}: {
  title: string;
  text: string;
  strong: boolean;
  reduce: boolean;
  onClose: () => void;
}) {
  useEffect(() => {
    playSound(strong ? "end" : "correct");
  }, [strong]);

  const bits = Array.from({ length: 18 }, (_, index) => ({
    left: `${(index * 53) % 100}%`,
    delay: `${(index % 6) * 0.08}s`,
    color: COLORS[index % COLORS.length],
  }));

  return (
    <div className="celebrate-back" onClick={onClose}>
      {!reduce && (
        <div className="confetti" aria-hidden="true">
          {bits.map((bit, index) => (
            <i key={index} style={{ left: bit.left, animationDelay: bit.delay, background: bit.color }} />
          ))}
        </div>
      )}
      <div className="celebrate-card" role="dialog" aria-label={title} onClick={(event) => event.stopPropagation()}>
        <p className="eyebrow">{strong ? "Отметка" : "Готово"}</p>
        <h2>{title}</h2>
        <p>{text}</p>
        <button type="button" className="btn" onClick={onClose}>Дальше</button>
      </div>
    </div>
  );
}

export function motionReduced(setting: boolean): boolean {
  if (setting) return true;
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

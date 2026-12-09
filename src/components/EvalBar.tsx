import { formatEval, whiteShare } from "../lib/analysis";

export function EvalBar({
  cp,
  mate,
  vertical = false,
}: {
  cp: number | null;
  mate: number | null;
  vertical?: boolean;
}) {
  const white = whiteShare(cp, mate);
  const label = formatEval(cp, mate);
  return (
    <div className={vertical ? "eval eval-v" : "eval eval-h"} aria-label={`Оценка ${label}`}>
      <span className="eval-white" style={vertical ? { height: `${white}%` } : { width: `${white}%` }} />
      <span className="eval-label">{label}</span>
    </div>
  );
}

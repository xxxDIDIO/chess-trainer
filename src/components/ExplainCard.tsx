import type { ReactNode } from "react";
import type { ExplainKind, ExplainNote } from "../lib/explore";
import { sanToRu } from "../lib/notation";

const LABEL: Record<ExplainKind, string> = {
  idea: "Идея",
  threat: "Угроза",
  mistake: "Ошибка",
  plan: "План",
};

export function ExplainStack({ notes }: { notes: ExplainNote[] }) {
  if (notes.length === 0) return null;
  return (
    <div className="explain-stack">
      {notes.map((note) => (
        <ExplainCard key={`${note.kind}:${note.title}`} kind={note.kind} title={note.title} text={note.text} moves={note.moves} />
      ))}
    </div>
  );
}

export function ExplainCard({ kind, title, text, moves = [] }: { kind: ExplainKind; title: string; text: string; moves?: string[] }) {
  return (
    <article className={`explain-card ${kind}`}>
      <span className="explain-icon" aria-hidden="true">{LABEL[kind].slice(0, 1)}</span>
      <div>
        <p className="explain-kicker">{LABEL[kind]}</p>
        <h3>{title}</h3>
        <p>{highlight(text, moves)}</p>
      </div>
    </article>
  );
}

function highlight(text: string, moves: string[]): ReactNode {
  const tokens = [...new Set(moves.flatMap((move) => [move, sanToRu(move)]).filter((token) => token.length > 1))];
  if (tokens.length === 0) return text;
  const pattern = new RegExp(`(${tokens.map(escapeReg).join("|")})`, "g");
  return text.split(pattern).map((part, index) => (
    tokens.includes(part) ? <strong key={index} className="move">{part}</strong> : <span key={index}>{part}</span>
  ));
}

function escapeReg(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

import { parseInfo, type SearchInfo } from "./analysis";

function engineUrl(): string {
  const base = import.meta.env.BASE_URL || "/";
  return `${base.endsWith("/") ? base : `${base}/`}stockfish/stockfish-19-lite-single.js`;
}

export class UciEngine {
  private handler: ((line: string) => void) | null = null;
  private tail: Promise<unknown> = Promise.resolve();

  constructor(private worker: Worker) {
    worker.onmessage = (event: MessageEvent) => {
      if (typeof event.data !== "string") return;
      for (const part of event.data.split(/\r?\n/)) {
        const line = part.trim();
        if (line) this.handler?.(line);
      }
    };
  }

  private enqueue<T>(job: () => Promise<T>): Promise<T> {
    const run = this.tail.then(job, job);
    this.tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  private waitFor(pred: (line: string) => boolean, timeoutMs: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.handler = null;
        reject(new Error("Движок не ответил"));
      }, timeoutMs);
      this.handler = (line) => {
        if (!pred(line)) return;
        clearTimeout(timer);
        this.handler = null;
        resolve();
      };
    });
  }

  private async boot(): Promise<void> {
    this.worker.postMessage("uci");
    await this.waitFor((line) => line === "uciok" || line.startsWith("uciok"), 20000);
    this.worker.postMessage("setoption name Hash value 16");
    this.worker.postMessage("isready");
    await this.waitFor((line) => line.includes("readyok"), 20000);
    this.worker.postMessage("ucinewgame");
  }

  private runSearch(fen: string, limit: { movetime?: number; depth?: number }): Promise<SearchInfo> {
    const command = limit.depth ? `go depth ${limit.depth}` : `go movetime ${limit.movetime ?? 200}`;
    const timeoutMs = (limit.movetime ?? (limit.depth ?? 8) * 700) + 8000;
    return new Promise((resolve, reject) => {
      let cp: number | null = null;
      let mate: number | null = null;
      let depth = 0;
      let pv: string[] = [];
      const timer = setTimeout(() => {
        this.handler = null;
        this.worker.postMessage("stop");
        reject(new Error("Движок не ответил"));
      }, timeoutMs);
      this.handler = (line) => {
        const info = parseInfo(line);
        if (info) {
          cp = info.cp;
          mate = info.mate;
          depth = info.depth;
          pv = info.pv;
        }
        if (!line.startsWith("bestmove")) return;
        clearTimeout(timer);
        this.handler = null;
        const parts = line.split(/\s+/);
        resolve({
          bestmove: parts[1] || "(none)",
          ponder: parts[2] === "ponder" ? parts[3] : undefined,
          cp,
          mate,
          depth,
          pv,
        });
      };
      this.worker.postMessage(`position fen ${fen}`);
      this.worker.postMessage(command);
    });
  }

  search(fen: string, limit: { movetime?: number; depth?: number }): Promise<SearchInfo> {
    return this.enqueue(() => this.runSearch(fen, limit));
  }

  requestStop(): void {
    this.worker.postMessage("stop");
  }

  terminate(): void {
    this.worker.terminate();
  }

  static start(): Promise<UciEngine> {
    const engine = new UciEngine(new Worker(engineUrl()));
    return engine.enqueue(() => engine.boot()).then(() => engine);
  }
}

let singleton: Promise<UciEngine> | null = null;

export function getEngine(): Promise<UciEngine> {
  if (!singleton) {
    singleton = UciEngine.start().catch((error) => {
      singleton = null;
      throw error;
    });
  }
  return singleton;
}

export async function resetEngine(): Promise<void> {
  const current = singleton;
  singleton = null;
  if (!current) return;
  try {
    (await current).terminate();
  } catch {
    /* the failed engine is already dropped */
  }
}

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { AppState } from "./types";
import { dateKey } from "./lib/dates";
import { loadState, normalizeState, saveState } from "./lib/storage";

type Store = {
  state: AppState;
  today: string;
  update: (fn: (state: AppState) => AppState) => void;
  replace: (state: AppState) => void;
};

const Ctx = createContext<Store | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(() => loadState());
  const [today, setToday] = useState(() => dateKey());

  useEffect(() => {
    saveState(state);
  }, [state]);

  useEffect(() => {
    const timer = window.setInterval(() => setToday(dateKey()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const update = useCallback((fn: (state: AppState) => AppState) => {
    setState((current) => fn(current));
  }, []);

  const replace = useCallback((next: AppState) => {
    setState(normalizeState(next));
  }, []);

  const value = useMemo(() => ({ state, today, update, replace }), [state, today, update, replace]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): Store {
  const value = useContext(Ctx);
  if (!value) throw new Error("useApp outside provider");
  return value;
}

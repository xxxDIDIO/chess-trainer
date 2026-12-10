import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { AppState } from "./types";
import { adoptRemote, pullAccountState, pushAccountState, readSession, signIn, signOut, signUp, type AccountUser } from "./lib/account";
import { dateKey } from "./lib/dates";
import { loadState, normalizeState, saveState } from "./lib/storage";

type Store = {
  state: AppState;
  today: string;
  user: AccountUser | null;
  update: (fn: (state: AppState) => AppState) => void;
  replace: (state: AppState) => void;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<{ user: AccountUser; active: boolean }>;
  signOut: () => Promise<void>;
  patchUser: (user: AccountUser) => void;
};

const Ctx = createContext<Store | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(() => loadState());
  const [today, setToday] = useState(() => dateKey());
  const [user, setUser] = useState<AccountUser | null>(null);
  const canSync = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    let alive = true;
    readSession()
      .then(async (session) => {
        if (!alive || !session) return;
        try {
          const remote = await pullAccountState();
          const merged = adoptRemote(loadState(), remote);
          if (!alive) return;
          canSync.current = session.verified === true;
          setUser(session);
          setState(merged);
        } catch {
          if (!alive) return;
          canSync.current = false;
          setUser(session);
        }
      })
      .catch(() => {
        canSync.current = false;
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    saveState(state);
    if (!user || !canSync.current) return;
    const timer = window.setTimeout(() => {
      void pushAccountState(stateRef.current).catch(() => undefined);
    }, 800);
    return () => window.clearTimeout(timer);
  }, [state, user]);

  useEffect(() => {
    const flush = () => {
      if (!canSync.current) return;
      void pushAccountState(stateRef.current).catch(() => undefined);
    };
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, []);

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

  const doSignIn = useCallback(async (email: string, password: string) => {
    const session = await signIn(email, password);
    canSync.current = session.verified === true;
    if (!session.verified) {
      setUser(session);
      return;
    }
    const remote = await pullAccountState();
    const merged = adoptRemote(loadState(), remote);
    setUser(session);
    setState(merged);
  }, []);

  const doSignUp = useCallback(async (email: string, password: string) => {
    const result = await signUp(email, password);
    if (!result.active || result.user.verified !== true) {
      setUser(result.user);
      return result;
    }
    const remote = await pullAccountState();
    const merged = adoptRemote(loadState(), remote);
    canSync.current = true;
    setUser(result.user);
    setState(merged);
    return result;
  }, []);

  const patchUser = useCallback((next: AccountUser) => setUser(next), []);

  const doSignOut = useCallback(async () => {
    canSync.current = false;
    await signOut();
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ state, today, user, update, replace, signIn: doSignIn, signUp: doSignUp, signOut: doSignOut, patchUser }),
    [state, today, user, update, replace, doSignIn, doSignUp, doSignOut, patchUser],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): Store {
  const value = useContext(Ctx);
  if (!value) throw new Error("useApp outside provider");
  return value;
}

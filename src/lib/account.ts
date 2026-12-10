import type { AppState } from "../types";
import { mergeAppState, stateForServer } from "./merge";
import { normalizeState } from "./storage";

export type AccountUser = { id: string; email?: string };

async function errorText(response: Response): Promise<string> {
  try {
    const data = await response.json();
    if (data && typeof data.error === "string" && data.error) return data.error;
  } catch {
    /* the body was not JSON */
  }
  return "Не получилось. Попробуй ещё раз.";
}

async function postAccount(path: string, body: unknown): Promise<AccountUser> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Нет связи с программой. Запусти «Запустить.bat» и открой сайт из чёрного окна.");
  }
  if (!response.ok) throw new Error(await errorText(response));
  return response.json();
}

export async function readSession(): Promise<AccountUser | null> {
  try {
    const response = await fetch("/api/me", { credentials: "include" });
    if (!response.ok) return null;
    const data = await response.json();
    if (!data || typeof data.id !== "string") return null;
    return { id: data.id, email: typeof data.email === "string" ? data.email : undefined };
  } catch {
    return null;
  }
}

export async function pullAccountState(): Promise<AppState | null> {
  const response = await fetch("/api/state", { credentials: "include" });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error(String(response.status));
  const data = await response.json();
  if (!data) return null;
  return normalizeState(data);
}

export async function pushAccountState(state: AppState): Promise<void> {
  const response = await fetch("/api/state", {
    method: "PUT",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(stateForServer(state)),
  });
  if (!response.ok) throw new Error(String(response.status));
}

export async function signIn(email: string, password: string): Promise<AccountUser> {
  return postAccount("/api/login", { email, password });
}

export async function signUp(email: string, password: string): Promise<{ user: AccountUser; active: boolean }> {
  const user = await postAccount("/api/signup", { email, password });
  return { user, active: true };
}

export function authErrorText(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "Не получилось. Попробуй ещё раз.";
}

export async function signOut(): Promise<void> {
  try {
    await fetch("/api/logout", { method: "POST", credentials: "include" });
  } catch {
    /* the screen still returns to the local trainer */
  }
}

export async function changePassword(password: string): Promise<void> {
  let response: Response;
  try {
    response = await fetch("/api/password", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password }),
    });
  } catch {
    throw new Error("Нет связи с программой. Запусти «Запустить.bat» и открой сайт из чёрного окна.");
  }
  if (!response.ok) throw new Error(await errorText(response));
}

export function adoptRemote(local: AppState, remote: AppState | null): AppState {
  return mergeAppState(local, remote);
}

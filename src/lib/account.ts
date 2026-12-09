import { AuthError, MissingIdentityError, getUser, handleAuthCallback, login, logout, requestPasswordRecovery, signup, updateUser, type User } from "@netlify/identity";
import type { AppState } from "../types";
import { mergeAppState, stateForServer } from "./merge";
import { normalizeState } from "./storage";

export type AccountUser = { id: string; email?: string };

export function toAccountUser(user: User | null): AccountUser | null {
  if (!user) return null;
  return { id: user.id, email: user.email };
}

export async function readSession(): Promise<AccountUser | null> {
  try {
    const callback = await handleAuthCallback();
    if (callback?.type === "recovery") {
      sessionStorage.setItem("egor-set-password", "1");
      if (location.pathname !== "/login") location.assign("/login");
    }
  } catch {
    /* no token in the address, or Identity is not enabled yet */
  }
  try {
    return toAccountUser(await getUser());
  } catch {
    return null;
  }
}

async function authed(path: string, init?: RequestInit): Promise<Response> {
  return fetch(path, { ...init, credentials: "include" });
}

export async function pullAccountState(): Promise<AppState | null> {
  const response = await authed("/api/state");
  if (response.status === 401) return null;
  if (!response.ok) throw new Error(String(response.status));
  const data = await response.json();
  if (!data) return null;
  return normalizeState(data);
}

export async function pushAccountState(state: AppState): Promise<void> {
  const response = await authed("/api/state", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(stateForServer(state)),
  });
  if (!response.ok) throw new Error(String(response.status));
}

export async function signIn(email: string, password: string): Promise<AccountUser> {
  return toAccountUser(await login(email, password))!;
}

export async function signUp(email: string, password: string): Promise<{ user: AccountUser; active: boolean }> {
  const created = await signup(email, password);
  const session = await getUser();
  return { user: toAccountUser(created)!, active: session !== null };
}

export function authErrorText(error: unknown): string {
  if (error instanceof MissingIdentityError) {
    return "Вход ещё не включён. В Netlify открой Identity и нажми Enable Identity.";
  }
  if (error instanceof AuthError && (error.status === 400 || error.status === 401 || error.status === 422)) {
    return "Почта или пароль не подошли. Если только что регистрировался, сначала открой письмо и подтверди адрес.";
  }
  return "Не получилось. Попробуй ещё раз.";
}

export async function signOut(): Promise<void> {
  await logout();
}

export async function sendPasswordReset(email: string): Promise<void> {
  await requestPasswordRecovery(email);
}

export async function setNewPassword(password: string): Promise<void> {
  await updateUser({ password });
  sessionStorage.removeItem("egor-set-password");
}

export function adoptRemote(local: AppState, remote: AppState | null): AppState {
  return mergeAppState(local, remote);
}

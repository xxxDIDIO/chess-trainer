import type { AppState } from "../types";
import { mergeAppState, stateForServer } from "./merge";
import { normalizeState } from "./storage";

export type AccountUser = { id: string; email?: string; verified?: boolean; nickname?: string; avatar?: string };

export type PublicConfig = { google: boolean; telegram: boolean; devMail: boolean };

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
    return {
      id: data.id,
      email: typeof data.email === "string" ? data.email : undefined,
      verified: data.verified === true,
      nickname: typeof data.nickname === "string" ? data.nickname : undefined,
      avatar: typeof data.avatar === "string" ? data.avatar : undefined,
    };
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

async function postOk(path: string, body: unknown): Promise<Response> {
  const response = await fetch(path, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(await errorText(response));
  return response;
}

export async function verifyCode(code: string): Promise<AccountUser> {
  const response = await postOk("/api/verify", { code });
  return response.json();
}

export async function resendCode(): Promise<void> {
  await postOk("/api/verify/resend", {});
}

export async function requestReset(email: string): Promise<void> {
  await postOk("/api/reset/request", { email });
}

export async function resetPassword(email: string, code: string, password: string): Promise<void> {
  await postOk("/api/reset", { email, code, password });
}

export async function requestEmailChange(email: string): Promise<void> {
  await postOk("/api/email/request", { email });
}

export async function confirmEmailChange(code: string): Promise<AccountUser> {
  const response = await postOk("/api/email/confirm", { code });
  return response.json();
}

export async function loadSessions(): Promise<{ id: string; created: string; device?: string; current: boolean }[]> {
  const response = await fetch("/api/sessions", { credentials: "include" });
  if (!response.ok) return [];
  return response.json();
}

export async function logoutAll(): Promise<void> {
  await postOk("/api/logout-all", {});
}

export async function saveProfile(nickname: string, avatar: string): Promise<AccountUser> {
  const response = await postOk("/api/profile", { nickname, avatar });
  return response.json();
}

export async function deleteAccount(password: string): Promise<void> {
  await postOk("/api/account/delete", { password });
}

export async function loadConfig(): Promise<PublicConfig> {
  try {
    const response = await fetch("/api/config");
    if (!response.ok) return { google: false, telegram: false, devMail: true };
    return response.json();
  } catch {
    return { google: false, telegram: false, devMail: true };
  }
}

export async function telegramPin(): Promise<string> {
  const response = await postOk("/api/telegram/pin", {});
  const data = await response.json();
  return String(data.code ?? "");
}

export function adoptRemote(local: AppState, remote: AppState | null): AppState {
  return mergeAppState(local, remote);
}

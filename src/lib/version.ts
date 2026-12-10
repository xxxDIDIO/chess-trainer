export type AppVersion = {
  version: string;
  updateReady: boolean;
  updateVersion: string;
};

export async function loadVersion(): Promise<AppVersion | null> {
  try {
    const response = await fetch("/api/version");
    if (!response.ok) return null;
    return response.json();
  } catch {
    return null;
  }
}

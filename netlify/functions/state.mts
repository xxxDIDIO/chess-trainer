import { getStore } from "@netlify/blobs";
import { getUser } from "@netlify/identity";
import type { Config } from "@netlify/functions";

export default async (req: Request) => {
  const user = await getUser();
  if (!user) return new Response("Нужно войти", { status: 401 });
  const store = getStore("app-state");
  if (req.method === "GET") {
    const data = await store.get(user.id, { type: "json" });
    return Response.json(data ?? null);
  }
  if (req.method === "PUT") {
    const body = await req.json();
    await store.setJSON(user.id, body);
    return Response.json({ ok: true });
  }
  return new Response("Метод не поддерживается", { status: 405 });
};

export const config: Config = { path: "/api/state", method: ["GET", "PUT"] };

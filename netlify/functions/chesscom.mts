const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 EgorChessTrainer/1.0";

export default async (req: Request) => {
  const path = new URL(req.url).searchParams.get("path") ?? "";
  if (!path.startsWith("/pub/player/")) {
    return Response.json({ error: "bad path" }, { status: 400 });
  }
  let status = 502;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(`https://api.chess.com${path}`, {
        headers: { Accept: "application/json", "User-Agent": UA },
      });
      status = response.status;
      if (response.ok) {
        return new Response(await response.text(), {
          headers: {
            "content-type": "application/json; charset=utf-8",
            "cache-control": "public, max-age=30",
            "access-control-allow-origin": "*",
          },
        });
      }
      if (status !== 403 && status !== 429 && status < 500) break;
    } catch {
      status = 502;
    }
    await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)));
  }
  return Response.json({ error: status }, { status });
};

export const config = { path: "/api/chess" };

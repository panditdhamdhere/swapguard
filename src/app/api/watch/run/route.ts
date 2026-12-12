import { getConfig, redact } from "@/lib/config";
import { runWatchCycle } from "@/lib/watch";
import { acquireWatchLock } from "@/lib/watchStore";

let lastRunAt = 0;
const GAP_MS = 60_000;

function authorized(request: Request): boolean {
  const secret = process.env.WATCH_SECRET?.trim() ?? "";
  if (!secret) return process.env.VERCEL !== "1" && getConfig().dataMode === "mock";
  return request.headers.get("x-watch-secret") === secret;
}

export async function POST(request: Request): Promise<Response> {
  if (!authorized(request)) {
    return Response.json({ error: "Watch secret required" }, { status: 401 });
  }
  const now = Date.now();
  if (now - lastRunAt < GAP_MS) {
    return Response.json({ error: "A watch cycle already ran in the last 60 seconds" }, { status: 429 });
  }
  try {
    if (!(await acquireWatchLock())) {
      return Response.json({ error: "Another watch cycle is in progress" }, { status: 429 });
    }
    lastRunAt = now;
    const report = await runWatchCycle();
    return Response.json(JSON.parse(redact(JSON.stringify(report))));
  } catch {
    lastRunAt = 0;
    return Response.json({ error: "The watch cycle failed" }, { status: 500 });
  }
}

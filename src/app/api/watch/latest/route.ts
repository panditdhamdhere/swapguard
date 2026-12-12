import { connection } from "next/server";
import { getConfig, redact } from "@/lib/config";
import { getLatestWatchReport, runWatchCycle } from "@/lib/watch";

export async function GET(): Promise<Response> {
  await connection();
  try {
    const existing = await getLatestWatchReport();
    const report =
      existing ??
      (getConfig().dataMode === "mock" ? await runWatchCycle() : null);
    if (!report) {
      return Response.json({ error: "No watch report yet" }, { status: 404 });
    }
    return Response.json(JSON.parse(redact(JSON.stringify(report))));
  } catch {
    return Response.json({ error: "The watch report failed" }, { status: 500 });
  }
}

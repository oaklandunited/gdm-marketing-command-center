import superjson from "superjson";
import { requireViewer, ViewerRequiredError } from "@floot/viewer";
import { db } from "../helpers/db";
import { zernioSync } from "../helpers/zernioSync";
import { schema, type OutputType } from "./sync_POST.schema";

export async function handle(request: Request) {
  try {
    const viewer = requireViewer();
    schema.parse(superjson.parse(await request.text()) ?? {});

    // One sync at a time: a run younger than 10 minutes still marked running blocks another.
    const active = await db
      .selectFrom("syncRuns")
      .select("id")
      .where("status", "=", "running")
      .where("startedAt", ">", new Date(Date.now() - 10 * 60_000))
      .executeTakeFirst();
    if (active) {
      return new Response(superjson.stringify({ error: "A sync is already running. Try again in a minute." }), {
        status: 409,
      });
    }

    const result = await zernioSync(`manual:${viewer.userId}`);
    return new Response(superjson.stringify(result satisfies OutputType), {
      status: result.status === "succeeded" ? 200 : 502,
    });
  } catch (error) {
    if (error instanceof ViewerRequiredError) throw error;
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "Sync failed" }),
      { status: 500 }
    );
  }
}
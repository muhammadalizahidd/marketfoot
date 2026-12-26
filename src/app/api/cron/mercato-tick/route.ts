import { timingSafeEqual } from "node:crypto";

import { runMercatoTick } from "@/services/transfers/mercato-cycle";

export const dynamic = "force-dynamic";

/**
 * Mercato scheduler (docs/MERCATO_CYCLE_PLAN.md M8). Called every 5 minutes by the VPS timer (deploy/vps/marketfoot-mercato.timer) with the
 * shared secret in `x-cron-secret`. Runs the steps whose planned time has passed; every step is idempotent and audited.
 */
async function handle(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("x-cron-secret") ?? "";
  if (!secret || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret))) return new Response("Forbidden", { status: 403 });
  const result = await runMercatoTick();
  return Response.json(result);
}

export const POST = handle;

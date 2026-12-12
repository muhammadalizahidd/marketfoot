// Netlify Scheduled Function: every 5 minutes, ask the app to run the Mercato scheduler (docs/MERCATO_CYCLE_PLAN.md M8).
// Needs CRON_SECRET set in the Netlify site environment (same value the app reads). Scheduled functions only run on the
// published production deploy. The database enforces the closing time itself, so a late tick never lets an order through.
export default async () => {
  const origin = process.env.URL ?? process.env.APP_URL;
  const secret = process.env.CRON_SECRET;
  if (!origin || !secret) return new Response("CRON_SECRET or URL missing", { status: 500 });
  const response = await fetch(`${origin}/api/cron/mercato-tick`, { method: "POST", headers: { "x-cron-secret": secret } });
  return new Response(await response.text(), { status: response.status });
};

export const config = { schedule: "*/5 * * * *" };

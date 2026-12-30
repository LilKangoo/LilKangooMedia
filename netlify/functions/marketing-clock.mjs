import { report } from "../../lib/marketing/whatsapp.mjs";
import { advance } from "../../lib/marketing/core.mjs";
import { change, tick, pending, commissioning } from "../../lib/marketing/server.mjs";
export default async function () {
  if (
    !process.env.SUPABASE_SERVICE_ROLE_KEY ||
    !process.env.SUPABASE_URL ||
    !(await pending())
  )
    return;
  if (await commissioning()) return;
  if (process.env.MO_WORKER === "on") await Promise.all([tick(), report()]);
  else await change(s => advance(s));
}
export const config = { schedule: "* * * * *" };

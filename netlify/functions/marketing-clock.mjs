import { report } from "../../lib/marketing/whatsapp.mjs";
import { tick, pending, commissioning } from "../../lib/marketing/server.mjs";
export default async function () {
  if (
    !process.env.SUPABASE_SERVICE_ROLE_KEY ||
    !process.env.SUPABASE_URL ||
    !(await pending())
  )
    return;
  if (await commissioning()) return;
  if (process.env.MO_WORKER === "on") await Promise.all([tick(), report()]);
}
export const config = { schedule: "* * * * *" };

import { report } from "../../lib/marketing/whatsapp.mjs";
import { tick, pending } from "../../lib/marketing/server.mjs";
export default async function () {
  if (process.env.MO_WORKER === "on" && (await pending()))
    await Promise.all([tick(), report()]);
}
export const config = { schedule: "* * * * *" };

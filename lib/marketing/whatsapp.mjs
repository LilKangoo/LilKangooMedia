import { createHmac, timingSafeEqual } from "node:crypto";
import { clock, stats, plus, week } from "../../assets/lkm-v3/office-model.mjs";
import { apply, audit, make, check } from "./core.mjs";
import { change, graph, reply, send } from "./server.mjs";
const e = process.env;
export function signed(raw, sig, secret) {
  if (!secret || !/^sha256=[a-f0-9]{64}$/.test(sig)) return false;
  return timingSafeEqual(
    createHmac("sha256", secret).update(raw).digest(),
    Buffer.from(sig.slice(7), "hex"),
  );
}
const panel = "https://lilkangoomedia.com/admin.html#marketing";
export function command(s, m) {
  if (s.seen.includes(m.id)) return false;
  const t = (m.text?.body || m[m.type]?.caption || "").trim().slice(0, 1800);
  const lower = t.toLowerCase(),
    day = clock(Date.now()).slice(0, 10);
  const brands = s.brands.filter(
    (b) =>
      lower.includes(b.name.toLowerCase()) ||
      lower.includes(new URL(b.site).hostname.toLowerCase()),
  );
  const b = brands.length === 1 ? brands[0] : null;
  s.seen.push(m.id);
  audit(s, "WhatsApp • " + m.type + " • " + t, b?.id);
  if (/^(stop|wstrzymaj( wszystkie)? publikacje)[.!]?$/i.test(t)) {
    apply(s, { op: "pause", value: true });
    return "STOP • kolejka wstrzymana. Sprawdź operacje już w toku.";
  }
  if (/zatwierdzam|akceptuję/i.test(t))
    return "Potwierdź wybraną wersję w panelu: " + panel;
  if (/pokaż|status/i.test(t))
    return (
      s.jobs
        .filter((j) => j.status === "review" && (!b || j.brand === b.id))
        .slice(0, 10)
        .map(
          (j) => j.id.slice(0, 8) + " " + j.channel + " " + j.body.slice(0, 90),
        )
        .join("\n") +
      "\n" +
      panel
    );
  if (!b)
    return "Podaj jedną nazwę marki w wiadomości lub podpisie załącznika.";
  if (["image", "video", "audio"].includes(m.type))
    return { brand: b.id, remote: m[m.type].id, key: crypto.randomUUID() };
  if (!t) return "Wyślij polecenie tekstowe.";
  const n = Number(lower.match(/(\d+)\s+post/)?.[1] || 1);
  if (/post/.test(lower) && !/zmień/.test(lower)) {
    const channel = b.channels.find((c) => c !== "Blog");
    if (n > 7 || n < 1 || !channel)
      return "Wybierz 1–7 postów i włącz kanał społecznościowy.";
    const start = lower.includes("tydzień") ? plus(week(day), 7) : plus(day, 1);
    for (let i = 0; i < n; i++)
      make(s, b, {
        agent: "content",
        channel,
        brief: t + " • " + (i + 1) + "/" + n,
        at: plus(start, i) + "T" + b.hour,
      });
    return "W kolejce: " + n + " • " + channel + (s.paused ? " • STOP" : "");
  }
  const agent = /zmień|stronie/.test(lower)
    ? "manager"
    : /artyku/.test(lower)
      ? "seo"
      : /reel|film/.test(lower)
        ? "video"
        : "manager";
  make(s, b, {
    agent,
    channel: agent === "seo" && b.channels.includes("Blog") ? "Blog" : "Brief",
    brief:
      (agent === "manager"
        ? "Przygotuj tylko propozycję i podgląd tekstu. "
        : "") + t,
  });
  return "Zapisano zadanie do sprawdzenia • " + panel;
}
async function notify(payload) {
  const r = await send(graph() + e.WA_PHONE_ID + "/messages", e.WA_TOKEN, {
    messaging_product: "whatsapp",
    to: e.WA_OWNER,
    ...payload,
  });
  const id = r.data.messages?.[0]?.id;
  check(id);
  await change((s) => audit(s, "WhatsApp • API przyjęło " + id));
}
export async function webhook(req) {
  if (
    ![
      e.META_APP_SECRET,
      e.META_VERSION,
      e.WA_VERIFY,
      e.WA_TOKEN,
      e.WA_PHONE_ID,
      e.WA_OWNER,
    ].every(Boolean)
  )
    return reply({}, 503);
  const q = new URL(req.url).searchParams;
  if (
    req.method === "GET" &&
    q.get("hub.mode") === "subscribe" &&
    q.get("hub.verify_token") === e.WA_VERIFY
  )
    return new Response(q.get("hub.challenge"));
  const raw = Buffer.from(await req.arrayBuffer());
  if (
    req.method !== "POST" ||
    !signed(raw, req.headers.get("x-hub-signature-256"), e.META_APP_SECRET)
  )
    return reply({}, 403);
  for (const entry of JSON.parse(raw).entry || [])
    for (const { value } of entry.changes || []) {
      if (value?.metadata?.phone_number_id !== e.WA_PHONE_ID) continue;
      for (const m of value.messages || []) {
        if (
          m.from !== e.WA_OWNER ||
          !m.id ||
          !(Math.abs(Date.now() / 1000 - Number(m.timestamp)) < 86400)
        )
          continue;
        let answer = await change((s) => command(s, m));
        if (answer && typeof answer === "object") {
          const item = answer;
          try {
            answer = await importMedia(item);
          } catch {
            await change((s) =>
              audit(s, "Błąd pobierania WhatsApp", item.brand),
            );
            answer = "Nie zapisano pliku. Dodaj go przez panel: " + panel;
          }
        }
        if (answer)
          await notify({ type: "text", text: { body: answer } }).catch(() =>
            change((s) => audit(s, "Błąd odpowiedzi WhatsApp")),
          );
      }
    }
  return reply({ ok: true });
}
export async function report() {
  if (
    !e.WA_TEMPLATE ||
    !e.WA_TOKEN ||
    !e.WA_OWNER ||
    !e.WA_PHONE_ID ||
    !e.META_VERSION
  )
    return;
  const [day, time] = clock(Date.now()).split("T");
  const msg = await change((s) => {
    if (s.paused || !s.report || s.sentDay === day || time < s.reportTime)
      return false;
    s.sentDay = day;
    audit(s, "Próba raportu WhatsApp");
    return s.brands
      .map((b) => {
        const a = stats(s, b, day),
          jobs = s.jobs.filter((j) => j.brand === b.id);
        const today = (k) =>
          jobs.filter((j) => j[k] && clock(j[k]).startsWith(day)).length;
        return (
          b.name +
          " • dziś szkice " +
          today("preparedAt") +
          ", publikacje " +
          today("publishedAt") +
          ", AI ~" +
          a.day.toFixed(4) +
          " EUR, czeka " +
          a.review +
          ", błędy " +
          jobs.filter((j) => j.error).length +
          ", zapytania w miesiącu " +
          (a.leads ?? "—")
        );
      })
      .join(" | ")
      .slice(0, 820);
  });
  if (msg)
    await notify({
      type: "template",
      template: {
        name: e.WA_TEMPLATE,
        language: { code: e.WA_LANG || "pl" },
        components: [
          { type: "body", parameters: [{ type: "text", text: msg }] },
        ],
      },
    }).catch(() =>
      change((s) => audit(s, "Raport WhatsApp • sprawdź dostarczenie")),
    );
}
async function importMedia(item) {
  const { brand, remote, key } = item;
  check(/^\d+$/.test(remote));
  const headers = { Authorization: "Bearer " + e.WA_TOKEN };
  const meta = await fetch(
    graph() + remote + "?phone_number_id=" + encodeURIComponent(e.WA_PHONE_ID),
    { headers, redirect: "error", signal: AbortSignal.timeout(3500) },
  );
  check(meta.ok);
  const info = await meta.json(),
    url = new URL(info.url),
    type = info.mime_type.split(";")[0];
  check(
    url.origin === "https://lookaside.fbsbx.com" &&
      info.file_size > 0 &&
      info.file_size <= 16777216 &&
      [
        "image/jpeg",
        "image/png",
        "video/mp4",
        "audio/ogg",
        "audio/mpeg",
        "audio/mp4",
      ].includes(type),
  );
  const response = await fetch(url, {
    headers,
    redirect: "error",
    signal: AbortSignal.timeout(6500),
  });
  check(response.ok);
  const bytes = await response.arrayBuffer();
  check(bytes.byteLength === Number(info.file_size));
  const service = e.SUPABASE_SERVICE_ROLE_KEY;
  const result = await fetch(
    e.SUPABASE_URL.replace(/\/$/, "") +
      "/storage/v1/object/lkm-marketing/" +
      brand +
      "/" +
      key,
    {
      method: "POST",
      headers: {
        apikey: service,
        ...(service.startsWith("sb_")
          ? {}
          : { Authorization: "Bearer " + service }),
        "Content-Type": type,
      },
      body: bytes,
      signal: AbortSignal.timeout(6500),
    },
  );
  check(result.ok);
  await change((s) =>
    apply(s, {
      op: "media",
      brand,
      key,
      type,
      name: "WhatsApp " + clock(Date.now()) + " " + type,
    }),
  );
  return "Zapisano plik w bibliotece marki. " + panel;
}

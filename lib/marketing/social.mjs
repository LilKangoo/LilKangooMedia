import { google, analytics, resources, report } from "./audience.mjs";
import {
  randomBytes,
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  createHash,
} from "node:crypto";
const origin = "https://lilkangoomedia.com",
  redirect = origin + "/.netlify/functions/social-return";
const table = "/rest/v1/lkm_social_connections";
const networks = [...analytics, "Facebook", "Instagram", "LinkedIn"];
const assert = (
  ok,
  msg = "Nie udało się potwierdzić połączenia. Spróbuj ponownie.",
) => {
  if (!ok) throw new Error(msg);
};
const random = () => randomBytes(32).toString("hex");
const key = () =>
  hkdfSync(
    "sha256",
    process.env.MO_SOCIAL_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY,
    "LKM.social.v1",
    "connections",
    32,
  );
function seal(slot, value) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(slot));
  return Buffer.concat([
    iv,
    cipher.update(JSON.stringify(value), "utf8"),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64");
}
function open({ slot, sealed }) {
  const buf = Buffer.from(sealed, "base64"),
    d = createDecipheriv("aes-256-gcm", key(), buf.subarray(0, 12));
  d.setAAD(Buffer.from(slot));
  d.setAuthTag(buf.subarray(-16));
  return JSON.parse(
    Buffer.concat([d.update(buf.subarray(12, -16)), d.final()]).toString(),
  );
}
const route = (slot) => table + "?slot=eq." + encodeURIComponent(slot);
async function get(db, slot, consume = false) {
  const [row] = await db(route(slot), consume ? "DELETE" : "GET");
  return row && (!row.expires_at || Date.parse(row.expires_at) > Date.now())
    ? open(row)
    : null;
}
async function put(db, slot, value, temporary = false) {
  const data = {
    slot,
    sealed: seal(slot, value),
    expires_at: temporary ? new Date(Date.now() + 600000).toISOString() : null,
  };
  if (temporary || !(await db(route(slot), "PATCH", data)).length)
    await db(table, "POST", data);
}
const meta = (c) => !google(c) && c !== "LinkedIn" && c !== "LinkedStats";
const appSlot = (c) =>
  "app-" + (meta(c) ? "meta" : google(c) ? "google" : "linkedin");
const linkSlot = (b, c) => "link-" + b.id + "-" + c;
const valid = (x) => x?.token && (!x.until || x.until > Date.now() + 60000);
export async function savedLinks(db) {
  const rows = await db(table + "?slot=like.link-*");
  return new Map(rows.map((row) => [row.slot, open(row)]));
}
export function linked(links, b, c) {
  return links?.get(linkSlot(b, c));
}
export function canSend(links, b, j) {
  const x = linked(links, b, j.channel);
  return (
    x === undefined || Boolean(valid(x) && Date.parse(j.approved) > x.since)
  );
}
async function remote(url, token, params) {
  const r = await fetch(url, {
    method: params ? "POST" : "GET",
    headers: token ? { Authorization: "Bearer " + token } : {},
    body: params ? new URLSearchParams(params) : undefined,
    signal: AbortSignal.timeout(8000),
    redirect: "error",
  });
  assert(
    r.ok,
    "Dostawca odmówił dostępu. Sprawdź aplikację, wersję API i uprawnienia.",
  );
  try {
    return await r.json();
  } catch {
    throw Error("Nieprawidłowa odpowiedź dostawcy.");
  }
}
const digest = (v) => createHash("sha256").update(v).digest("hex");
async function choices(app, c, code, organization) {
  const body = {
    client_id: app.id,
    client_secret: app.secret,
    redirect_uri: redirect,
    code,
  };
  if (google(c)) {
    const t = await remote("https://oauth2.googleapis.com/token", null, {
      ...body,
      grant_type: "authorization_code",
    });
    return resources(c, t);
  }
  if (!meta(c)) {
    const t = await remote(
      "https://www.linkedin.com/oauth/v2/accessToken",
      null,
      { ...body, grant_type: "authorization_code" },
    );
    assert(t.access_token && Number(t.expires_in) > 0);
    if (organization) {
      const read = async (path) => {
        const res = await fetch("https://api.linkedin.com/rest/" + path, {
          headers: {
            Authorization: "Bearer " + t.access_token,
            "LinkedIn-Version": app.version,
            "X-Restli-Protocol-Version": "2.0.0",
          },
          redirect: "error",
          signal: AbortSignal.timeout(6000),
        });
        assert(
          res.ok,
          "LinkedIn nie potwierdził uprawnień do stron firmy. Sprawdź Community Management API.",
        );
        return res.json();
      };
      const ids = new Set();
      for (let start = 0; start < 1000; start += 100) {
        const { elements, paging } = await read(
          "organizationAcls?q=roleAssignee&role=ADMINISTRATOR&state=APPROVED&count=100&start=" +
            start,
        );
        for (const row of elements)
          if (
            row.state === "APPROVED" &&
            row.role === "ADMINISTRATOR" &&
            /^urn:li:organization:\d+$/.test(row.organization)
          )
            ids.add(row.organization);
        if (!paging?.links?.some((x) => x.rel === "next")) break;
      }
      assert(ids.size, "LinkedIn nie zwrócił stron, którymi administrujesz.");
      return Promise.all(
        [...ids].map(async (id) => {
          const company = await read(
            "organizations/" +
              id.split(":").pop() +
              "?projection=(id,localizedName)",
          ).catch(() => null);
          return {
            id,
            label: company?.localizedName || id,
            token: t.access_token,
            until: Date.now() + Number(t.expires_in) * 1000,
          };
        }),
      );
    }
    const p = await remote(
      "https://api.linkedin.com/v2/userinfo",
      t.access_token,
    );
    assert(/^[\w-]+$/.test(p.sub || ""));
    return [
      {
        id: "urn:li:person:" + p.sub,
        label: p.name || p.sub,
        token: t.access_token,
        until: Date.now() + Number(t.expires_in) * 1000,
      },
    ];
  }
  const api = "https://graph.facebook.com/" + app.version + "/";
  const short = await remote(api + "oauth/access_token", null, body);
  assert(short.access_token);
  const t = await remote(api + "oauth/access_token", null, {
    client_id: app.id,
    client_secret: app.secret,
    grant_type: "fb_exchange_token",
    fb_exchange_token: short.access_token,
  });
  assert(t.access_token);
  const { data: grants } = await remote(api + "me/permissions", t.access_token);
  assert(
    scopes[c].every((scope) =>
      grants.some((g) => g.permission === scope && g.status === "granted"),
    ),
    "Brakuje wymaganych zgód Meta.",
  );
  const ig = c === "Instagram" || c === "InstaStats";
  const { data } = await remote(
    api +
      "me/accounts?limit=100&fields=id,name,tasks,access_token" +
      (ig ? ",instagram_business_account{id,username}" : ""),
    t.access_token,
  );
  return data
    .filter(
      (p) =>
        p.access_token &&
        (analytics.includes(c) ||
          (p.tasks || []).some((a) =>
            [
              "CREATE_CONTENT",
              "MANAGE",
              "PROFILE_PLUS_CREATE_CONTENT",
              "PROFILE_PLUS_FULL_CONTROL",
            ].includes(a),
          )) &&
        (!ig || p.instagram_business_account?.id),
    )
    .map((p) => ({
      id: ig ? p.instagram_business_account.id : p.id,
      label: ig
        ? "@" +
          (p.instagram_business_account.username ||
            p.instagram_business_account.id) +
          " · " +
          p.name
        : p.name,
      token: p.access_token,
    }));
}
const scopes = {
  GA4: ["https://www.googleapis.com/auth/analytics.readonly"],
  Business: ["https://www.googleapis.com/auth/business.manage"],
  PageStats: ["pages_show_list", "pages_read_engagement", "read_insights"],
  InstaStats: [
    "pages_show_list",
    "pages_read_engagement",
    "instagram_basic",
    "instagram_manage_insights",
  ],
  Facebook: ["pages_show_list", "pages_read_engagement", "pages_manage_posts"],
  Instagram: [
    "pages_show_list",
    "pages_read_engagement",
    "instagram_basic",
    "instagram_content_publish",
  ],
  LinkedIn: ["openid", "profile", "w_member_social"],
};
export async function social(db, b, p, legacy) {
  const c = p.channel,
    op = p.action;
  assert(/^[a-z0-9-]+$/.test(b.id));
  if (op === "list") {
    const [m, l, g, links] = await Promise.all([
      get(db, "app-meta"),
      get(db, "app-linkedin"),
      get(db, "app-google"),
      savedLinks(db),
    ]);
    return {
      redirect,
      channels: networks.map((channel) => {
        const x = linked(links, b, channel),
          app = meta(channel) ? m : google(channel) ? g : l;
        return {
          channel,
          configured: !!app,
          version: app?.version,
          legacy: !!legacy[channel] && !x,
          connected: !!valid(x),
          label: x?.label,
          until: x?.until,
          expired: !!x?.token && !valid(x),
        };
      }),
    };
  }
  assert(networks.includes(c));
  const slot = linkSlot(b, c),
    appKey = appSlot(c),
    isMeta = meta(c);
  if (op === "setup") {
    assert(
      typeof p.id === "string" &&
        /^[\w.-]{4,180}$/.test(p.id) &&
        typeof p.secret === "string" &&
        p.secret.length >= 8 &&
        p.secret.length <= 512,
    );
    assert(
      google(c) ||
        (isMeta ? /^v\d{2}\.0$/ : /^20\d\d(0[1-9]|1[012])$/).test(p.version),
      "Sprawdź wersję API",
    );
    await put(db, appKey, { id: p.id, secret: p.secret, version: p.version });
    return { ok: true };
  }
  if (op === "disconnect") {
    assert(!legacy[c]);
    await put(db, slot, { disabled: true });
    return { ok: true };
  }
  assert(!legacy[c], "Kanał obsługiwany przez konfigurację serwera.");
  const app = await get(db, appKey);
  assert(app, "Skonfiguruj aplikację");
  if (op === "stats") {
    assert(analytics.includes(c));
    const x = await get(db, slot);
    assert(valid(x), "Połącz źródło ponownie");
    const token = google(c)
      ? (
          await remote("https://oauth2.googleapis.com/token", null, {
            client_id: app.id,
            client_secret: app.secret,
            refresh_token: x.token,
            grant_type: "refresh_token",
          })
        ).access_token
      : x.token;
    assert(token);
    const result = await report(c, x, token);
    return { ...result, label: x.label, at: new Date().toISOString() };
  }
  const stamp = digest(JSON.stringify(app));
  if (op === "start") {
    await db(
      table +
        "?expires_at=lt." +
        encodeURIComponent(new Date().toISOString()) +
        "&select=slot",
      "DELETE",
    );
    const organization = c === "LinkedStats" || (c === "LinkedIn" && p.organization === true);
    const state = random(),
      proof = random();
    await put(
      db,
      "state-" + state,
      { brand: b.id, c, stamp, organization, proof: digest(proof) },
      true,
    );
    const u = new URL(
      google(c)
        ? "https://accounts.google.com/o/oauth2/v2/auth"
        : isMeta
          ? "https://www.facebook.com/" + app.version + "/dialog/oauth"
          : "https://www.linkedin.com/oauth/v2/authorization",
    );
    u.search = new URLSearchParams({
      response_type: "code",
      client_id: app.id,
      redirect_uri: redirect,
      state,
      scope: c === "LinkedStats" ? "rw_organization_admin" : organization
        ? "r_organization_admin w_organization_social"
        : scopes[c].join(isMeta ? "," : " "),
    });
    if (google(c)) {
      u.searchParams.set("access_type", "offline");
      u.searchParams.set("prompt", "select_account consent");
    }
    return { url: u.href, state, proof };
  }
  assert(typeof p.ticket === "string" && /^[a-f0-9]{64}$/.test(p.ticket));
  assert(op === "finish" || op === "choose");
  const flow = await get(
    db,
    (op === "finish" ? "state-" : "pick-") + p.ticket,
    true,
  );
  assert(
    flow &&
      flow.brand === b.id &&
      flow.c === c &&
      flow.stamp === stamp &&
      flow.proof === digest(p.proof),
    "Sesja wygasła lub zmieniła się marka. Połącz ponownie.",
  );
  if (op === "finish") {
    assert(
      typeof p.code === "string" && p.code.length > 0 && p.code.length < 4096,
    );
    const list = await choices(app, c, p.code, flow.organization);
    assert(
      list.length,
      "Brak dostępnych kont. Sprawdź uprawnienia do firmy i włączone API.",
    );
    const ticket = random();
    await put(db, "pick-" + ticket, { ...flow, list }, true);
    return { ticket, accounts: list.map(({ id, label }) => ({ id, label })) };
  }
  const x = flow.list.find((item) => item.id === p.account);
  assert(valid(x));
  await put(db, slot, { ...x, version: app.version, since: Date.now() });
  return { ok: true };
}

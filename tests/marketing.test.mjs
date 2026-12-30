import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { initial, apply, make, plan } from "../lib/marketing/core.mjs";
import {
  api,
  tick,
  claim,
  publish,
  reserve,
} from "../lib/marketing/server.mjs";
import { signed, command, webhook } from "../lib/marketing/whatsapp.mjs";
import { utc, clock, stats } from "../assets/lkm-v3/office-model.mjs";
Object.assign(process.env, {
  SUPABASE_URL: "https://nvronzbkvwyyllbuidhw.supabase.co",
  SUPABASE_ANON_KEY: "test",
  SUPABASE_SERVICE_ROLE_KEY: "mock",
  OPENAI_API_KEY: "fake",
  MO_MODEL: "mock",
  MO_PUBLISH: "on",
  MO_INPUT_EUR_M: "1",
  MO_OUTPUT_EUR_M: "4",
  META_VERSION: "vXX",
  MO_LKM_PAGE_TOKEN: "test",
  MO_LKM_PAGE_ID: "test",
  MO_LKM_IG_ID: "ig",
  MO_LKM_LI_AUTHOR: "urn",
  MO_LKM_LI_TOKEN: "test",
  LI_VERSION: "test",
});
const json = (x, code = 200) => Response.json(x, { status: code });
function setup() {
  const s = initial(),
    b = s.brands[1];
  b.channels = ["Facebook", "Blog", "Instagram", "LinkedIn"];
  b.daily = 1;
  b.monthly = 2;
  s.paused = false;
  return { s, b };
}
function fake(s, external) {
  let row = { payload: s, revision: 0 };
  global.fetch = async (url, opts) => {
    if (url.includes("rpc/lkm_is_admin"))
      return json(opts.headers.Authorization === "Bearer admin");
    if (url.includes("/lkm_social_connections?")) return Response.json([]);
    if (!url.includes("/lkm_marketing?")) return external(url, opts);
    if (opts.method === "PATCH") {
      if (!url.endsWith("eq." + row.revision)) return json([]);
      row = JSON.parse(opts.body);
    }
    return json([row]);
  };
  return () => row.payload;
}
const req = (token) =>
  new Request("https://test", {
    headers: { authorization: "Bearer " + token },
  });
test("admin RPC only; public, expired and ordinary denied", async () => {
  fake(initial());
  assert.equal((await api(req("user"))).status, 403);
  assert.equal((await api(req("admin"))).status, 200);
  assert.equal((await api(new Request("https://test"))).status, 403);
});
test("new brand, edit, unique leads, separate access", () => {
  const { s, b } = setup();
  apply(s, { op: "brand", data: { ...b, name: "Other" } });
  const id = s.brands.at(-1).id;
  assert.notEqual(id, b.id);
  apply(s, { op: "brand", brand: id, data: { ...b, name: "Edited" } });
  assert.equal(s.brands.at(-1).name, "Edited");
  const p = { op: "lead", brand: id, name: "X", site: "https://example.com" };
  apply(s, p);
  assert.throws(() => apply(s, p));
  apply(s, { ...p, brand: b.id });
  const j = make(s, b, {
    agent: "seo",
    channel: "Blog",
    body: "Title\nArticle",
  });
  assert.throws(() => apply(s, { op: "reject", brand: id, id: j.id }));
});
test("Nicosia DST and deduplicated planning 7/14/30", () => {
  assert.throws(() => utc("2027-03-28T03:30"));
  assert.throws(() => utc("2027-10-31T03:30"));
  for (const n of [7, 14, 30]) {
    const { s, b } = setup();
    b.every = 1;
    assert.equal(plan(s, b, n, "2027-03-25"), 4 * n);
    assert.equal(plan(s, b, n, "2027-03-25"), 0);
    assert(s.jobs.every((j) => clock(j.at).endsWith("10:00")));
  }
});
test("batch approval, revise, Facebook URL, media scope, STOP", () => {
  const { s, b } = setup(),
    at = "2099-01-05T10:00";
  const j = make(s, b, {
    agent: "content",
    channel: "Facebook",
    body: b.ending,
    at,
  });
  const p = { id: j.id, brand: b.id, verified: true };
  apply(s, { ...p, op: "week", week: "2099-01-05" });
  assert.equal(j.status, "approved");
  apply(s, { ...p, op: "save", body: "https://example.org " + b.ending, at });
  assert.equal(j.status, "review");
  assert.throws(() => apply(s, { ...p, op: "approve" }));
  assert.throws(() =>
    apply(s, { ...p, op: "save", body: "x", media: "other" }),
  );
  apply(s, { op: "pause", value: true });
  assert.equal(claim(s), false);
});
test("limits fail closed including pending call", () => {
  const { s, b } = setup();
  b.daily = 0;
  const j = make(s, b, { agent: "content", channel: "Facebook", brief: "x" });
  assert(!reserve(s, b, j, "2027-01-01"));
  b.daily = 0.008;
  assert(reserve(s, b, j, "2027-01-01"));
  assert(!reserve(s, b, j, "2027-01-01"));
  b.monthly = 0.001;
  assert(!reserve(s, b, j, "2027-01-02"));
  assert(stats(s, b, "2027-01-01").day > 0);
});
for (const channel of ["Facebook", "Blog"])
  test(
    channel + " AI → review → approve → concurrent workers → one receipt",
    async () => {
      const { s, b } = setup();
      let calls = 0;
      const body =
        channel === "Blog" ? "Title\n<script>unsafe</script>" : b.ending;
      make(s, b, {
        agent: channel === "Blog" ? "seo" : "content",
        channel,
        brief: "test",
        at: "2099-01-05T10:00",
      });
      const get = fake(s, (url, o) => {
        if (url.includes("openai"))
          return json({
            status: "completed",
            output: [{ content: [{ type: "output_text", text: body }] }],
            usage: { input_tokens: 100, output_tokens: 100 },
          });
        calls++;
        if (channel === "Blog") {
          assert(!JSON.parse(o.body).body_html.includes("<script>"));
          return json([{ id: "ok" }]);
        }
        return json({ id: "ok" });
      });
      await tick();
      const x = get(),
        j = x.jobs[0];
      assert.equal(j.status, "review");
      assert.equal(j.charges[0].cost, 0.0005);
      apply(x, { op: "approve", brand: b.id, id: j.id, verified: true });
      j.at = new Date(Date.now() - 1000).toISOString();
      await Promise.all([tick(), tick()]);
      await tick();
      assert.equal(calls, 1);
      assert.equal(get().jobs[0].receipt.id, "ok");
    },
  );
test("429 retry waits and does not create second draft", async () => {
  const { s, b } = setup();
  make(s, b, { agent: "seo", channel: "Blog", brief: "x" });
  let n = 0;
  const get = fake(s, () =>
    ++n === 1
      ? json({ error: { code: "rate_limit_exceeded" } }, 429)
      : json({
          status: "completed",
          output: [{ content: [{ type: "output_text", text: "Good" }] }],
        }),
  );
  await tick();
  await tick();
  assert.equal(n, 1);
  get().jobs[0].retry = 0;
  await tick();
  assert.equal(get().jobs.length, 1);
  assert.equal(get().jobs[0].body, "Good");
});
test("lost publication response never resends", async () => {
  const { s, b } = setup();
  const j = make(s, b, {
    agent: "content",
    channel: "Facebook",
    body: b.ending,
  });
  Object.assign(j, {
    status: "approved",
    approvedRev: 1,
    at: new Date().toISOString(),
  });
  let n = 0;
  const get = fake(s, () => {
    n++;
    throw Error("timeout");
  });
  await tick();
  await tick();
  assert.equal(n, 1);
  assert.equal(get().jobs[0].status, "uncertain");
});
test("Instagram and LinkedIn return external ids", async () => {
  const { b } = setup();
  global.fetch = async (url) =>
    url.includes("object/sign")
      ? json({ signedURL: "/signed" })
      : url.includes("linkedin")
        ? new Response(null, { status: 201, headers: { "x-restli-id": "li" } })
        : json({ id: url.endsWith("publish") ? "ig" : "container" });
  for (const [channel, expected] of [
    ["LinkedIn", "li"],
    ["Instagram", "ig"],
  ])
    assert.equal(
      (
        await publish(b, {
          channel,
          media: channel === "Instagram" ? "image" : "",
          body: "x",
          rev: 1,
          approvedRev: 1,
        })
      ).id,
      expected,
    );
});
test("signed WhatsApp, deduplication, STOP, no short-circuit approval", async () => {
  const raw = Buffer.from("abc"),
    sig = "sha256=" + createHmac("sha256", "k").update(raw).digest("hex");
  assert(signed(raw, sig, "k"));
  assert(!signed(raw, sig, "bad"));
  const { s } = setup(),
    m = {
      id: "a",
      type: "text",
      text: { body: "Przygotuj 5 postów dla CyprusEye na przyszły tydzień" },
    };
  command(s, m);
  command(s, m);
  assert.equal(s.jobs.length, 5);
  command(s, { ...m, id: "b", text: { body: "Zatwierdzam post 123" } });
  assert(s.jobs.every((j) => j.status === "queued"));
  command(s, { ...m, id: "c", text: { body: "STOP" } });
  assert(s.paused);
});
test("read-only insights, no CRM personal data and Google micros converted", async () => {
  const { totals } = await import("../lib/marketing/insights.mjs");
  const { b } = setup();
  Object.assign(process.env, {
    MO_LKM_META_AD_ACCOUNT: "123",
    MO_LKM_META_AD_TOKEN: "fake",
    MO_LKM_GOOGLE_CUSTOMER: "123",
    MO_LKM_GOOGLE_REFRESH: "fake",
    GOOGLE_CLIENT_ID: "test",
    GOOGLE_CLIENT_SECRET: "test",
    GOOGLE_DEVELOPER_TOKEN: "test",
    GOOGLE_ADS_VERSION: "v25",
  });
  global.fetch = async (url, opts) => {
    if (opts.method === "HEAD") {
      assert(url.includes("select=id"));
      return new Response(null, { headers: { "content-range": "0-1/2" } });
    }
    if (url.includes("insights"))
      return json({
        data: [{ campaign_id: "1", spend: "2.75", account_currency: "EUR" }],
      });
    if (url.includes("oauth2")) return json({ access_token: "test" });
    assert(url.endsWith("googleAds:search"));
    return json({
      results: [
        {
          campaign: { id: "2" },
          customer: { currencyCode: "EUR" },
          metrics: { costMicros: "2500000" },
        },
      ],
    });
  };
  assert.equal((await totals(b, "MO_LKM_", "crm")).bookings, 2);
  assert.equal((await totals(b, "MO_LKM_", "google"))[0].spend, 2.5);
  assert.equal((await totals(b, "MO_LKM_", "meta"))[0].spend, 2.75);
});
test("WhatsApp rejects forged signatures and ignores non-owner", async () => {
  Object.assign(process.env, {
    WA_OWNER: "111",
    WA_PHONE_ID: "222",
    WA_TOKEN: "test",
    WA_VERIFY: "test",
    META_APP_SECRET: "test",
  });
  const get = fake(initial());
  const body = JSON.stringify({
    entry: [
      {
        changes: [
          {
            value: {
              metadata: { phone_number_id: "222" },
              messages: [
                {
                  from: "333",
                  timestamp: Date.now() / 1000,
                  id: "1234",
                  text: { body: "STOP" },
                },
              ],
            },
          },
        ],
      },
    ],
  });
  const request = (key) =>
    new Request("https://example.org", {
      method: "POST",
      body,
      headers: {
        "x-hub-signature-256":
          "sha256=" + createHmac("sha256", key).update(body).digest("hex"),
      },
    });
  assert.equal((await webhook(request("wrong"))).status, 403);
  assert.equal((await webhook(request("test"))).status, 200);
  assert.equal(get().seen.length, 0);
});
test("idle clock only wakes for due work and STOP clears wake time", async () => {
  const { wake } = await import("../lib/marketing/server.mjs");
  const { s, b } = setup();
  assert.equal(wake(s), null);
  const j = make(s, b, {
    agent: "seo",
    channel: "Blog",
    body: "Title\nArticle",
    at: "2099-01-05T10:00",
  });
  assert.equal(wake(s), null);
  apply(s, { op: "approve", brand: b.id, id: j.id, verified: true });
  assert.equal(wake(s), j.at);
  s.paused = true;
  assert.equal(wake(s), null);
});
test("commissioning can only create a private LKM brief once, even with concurrent schedules", async () => {
  const { commissioning } = await import("../lib/marketing/server.mjs");
  const s = initial();
  s.requestedBrief = "lkm-portfolio";
  const get = fake(s, (url, o) => {
    assert(url.includes("portfolio_galleries?"));
    assert.equal(o.method, "GET");
    return json([
      { slug: "products", visibility: "public", show_in_portfolio: true },
      { slug: "portraits", visibility: "private", show_in_portfolio: true },
      {
        slug: "video-portfolio",
        visibility: "public",
        show_in_portfolio: false,
      },
    ]);
  });
  const results = await Promise.all([commissioning(), commissioning()]);
  assert.equal(results.filter(Boolean).length, 1);
  assert.equal(await commissioning(), false);
  const a = get();
  assert(a.paused);
  assert.equal(a.jobs.length, 1);
  const j = a.jobs[0];
  assert.equal(j.brand, "lkm");
  assert.equal(j.status, "review");
  assert.equal(j.channel, "Brief");
  assert.deepEqual(j.sources, ["products"]);
  assert.equal(j.at, "");
  assert.equal(j.charges.length, 0);
});
test("portfolio plan only for LKM admin, no calls to providers or send", async () => {
  const s = initial();
  const get = fake(s, (url) => {
    assert(url.includes("portfolio_galleries?"));
    return json([
      { slug: "products", visibility: "public", show_in_portfolio: true },
    ]);
  });
  const post = (brand, v = 0) =>
    api(
      new Request("https://test", {
        method: "POST",
        headers: { authorization: "Bearer admin" },
        body: JSON.stringify({ brand, v, op: "portfolio-plan" }),
      }),
    );
  assert.equal((await post("cypruseye")).status, 400);
  assert.equal((await post("lkm")).status, 200);
  assert.equal((await post("lkm", 1)).status, 200);
  assert.equal(get().jobs.length, 1);
});
test("server-side draft lock prevents approved jobs from leaving even when credentials exist", async () => {
  process.env.MO_PUBLISH = "off";
  try {
    const { s, b } = setup(),
      j = make(s, b, { agent: "content", channel: "Facebook", body: b.ending });
    Object.assign(j, {
      status: "approved",
      approvedRev: 1,
      at: new Date().toISOString(),
    });
    assert.equal(claim(s), false);
    await assert.rejects(publish(b, j));
  } finally {
    process.env.MO_PUBLISH = "on";
  }
});
test("combined spend ceiling includes reservations across brands", () => {
  const { s, b } = setup();
  const other = make(s, s.brands[0], {
    agent: "content",
    channel: "Facebook",
    brief: "Other",
  });
  other.charges.push({ cost: 4.999, reserved: true, day: "2027-01-03" });
  const j = make(s, b, { agent: "content", channel: "Facebook", brief: "x" });
  assert.equal(reserve(s, b, j, "2027-01-04"), null);
  assert.ok(reserve(s, b, j, "2027-02-01"));
});
test("injected OpenAI-compatible endpoint generates exactly one private draft and records usage", async () => {
  process.env.OPENAI_BASE_URL = "https://gateway.example/v1";
  try {
    const { s, b } = setup();
    make(s, b, { agent: "manager", channel: "Brief", brief: "organic plan" });
    let calls = 0;
    const get = fake(s, (url, o) => {
      calls++;
      assert.equal(url, "https://gateway.example/v1/chat/completions");
      return json({
        id: "test-id",
        choices: [
          { finish_reason: "stop", message: { content: "private draft" } },
        ],
        usage: { prompt_tokens: 400, completion_tokens: 220 },
      });
    });
    await tick();
    await tick();
    assert.equal(calls, 1);
    assert.equal(get().jobs[0].status, "review");
    assert.equal(get().jobs[0].charges[0].input, 400);
  } finally {
    delete process.env.OPENAI_BASE_URL;
  }
});
for (const code of [
  "insufficient_quota",
  "credit_balance_exhausted",
  "project_spend_limit_exceeded",
  "api_key_spend_limit_exceeded",
  "unknown_provider_value",
]) {
  test(
    "429 " + code + " stops, releases reservation and keeps errors private",
    async () => {
      const { s, b } = setup();
      make(s, b, { agent: "content", channel: "Brief", brief: "private" });
      let calls = 0;
      const get = fake(s, () => {
        calls++;
        return json({ error: { code, message: "sensitive-value" } }, 429);
      });
      await tick();
      const j = get().jobs[0];
      assert.equal(j.status, "failed");
      assert.equal(
        j.error,
        "API HTTP 429 • " +
          (code === "unknown_provider_value" ? "unknown_limit" : code),
      );
      assert.equal(j.charges[0].cost, 0);
      assert.equal(j.charges[0].reserved, false);
      assert.equal(j.retry, undefined);
      assert(!JSON.stringify(get()).includes("sensitive-value"));
      await tick();
      assert.equal(calls, 1);
    },
  );
}
test("ChatGPT mode leaves manual and calendar requests private without provider calls", async () => {
  const { s, b } = setup();
  s.draftSource = "chatgpt";
  const j = make(s, b, { agent: "content", channel: "Brief", brief: "topic" });
  assert.equal(j.status, "chat_wait");
  plan(s, b, 7, "2027-01-01");
  assert.ok(s.jobs.every((x) => x.status === "chat_wait"));
  assert.equal(reserve(s, b, j, "2027-01-01"), null);
  let calls = 0;
  const get = fake(s, () => {
    calls++;
    return json({});
  });
  await tick();
  assert.equal(calls, 0);
  assert.equal(get().jobs[0].charges.length, 0);
  apply(s, { op: "save", brand: b.id, id: j.id, body: "My private copy" });
  assert.equal(j.status, "review");
  assert.equal(j.approvedRev, undefined);
  apply(s, { op: "redo", brand: b.id, id: j.id });
  assert.equal(s.jobs[0].status, "chat_wait");
  apply(s, { op: "reject", brand: b.id, id: s.jobs[0].id });
  assert.equal(s.jobs[0].status, "rejected");
});
test("Switching to ChatGPT holds pending jobs without touching other data", () => {
  const { s, b } = setup();
  const j = make(s, b, { agent: "seo", channel: "Blog", brief: "write" });
  s.draftSource = "chatgpt";
  claim(s);
  assert.equal(j.status, "chat_wait");
  assert.equal(j.charges.length, 0);
});
import { advance, passed } from "../lib/marketing/core.mjs";
import { suggest } from "../assets/lkm-v3/dispatch.mjs";
function chain() {
  const { s, b } = setup();
  s.draftSource = "chatgpt";
  s.paused = true;
  const brief = "Napisz artykuł o fotografii",
    p = {
      op: "delegate",
      brand: b.id,
      brief,
      batch: crypto.randomUUID(),
      parts: suggest(brief, b.channels),
    };
  assert.deepEqual(p.parts, ["seo:Blog"]);
  apply(s, p);
  assert.throws(() => apply(s, p));
  assert.equal(s.jobs.length, 1);
  const j = s.jobs[0];
  assert.ok(
    j.manual && j.status === "chat_wait" && j.brand === b.id && !j.body,
  );
  const reply = (body) => {
    Object.assign(j, { engine: "ChatGPT", status: "review", body });
    j.rev++;
    return advance(s);
  };
  assert.equal(reply("Dane https://example.com/a"), false);
  s.paused = false;
  assert.equal(advance(s, "another"), false);
  assert.equal(advance(s), true);
  assert.equal(j.flow.phase, "verify");
  const score = (n, critical = false) =>
    JSON.stringify({
      checks: Array.from({ length: 10 }, (_, i) => i < n),
      reasons: Array(10).fill("Uzasadnienie szczegółowe"),
      critical,
      note: "Ocena testowa",
      sources: ["https://example.com/a"],
    });
  return { j, s, b, score, reply };
}
test("Research, review, revision, owner gate and fresh audit on edits", () => {
  const { j, s, b, score, reply } = chain();
  const act = { op: "approve", brand: b.id, id: j.id, verified: true };
  assert.throws(() => apply(s, act));
  reply(score(9));
  assert.equal(j.flow.phase, "write");
  reply("Tytuł\nTekst");
  reply(score(8));
  assert.equal(j.flow.phase, "write");
  reply("Tytuł\nPoprawka");
  reply(score(10, true));
  assert.equal(j.flow.phase, "write");
  reply("Tytuł\nTekst końcowy");
  reply(score(9));
  assert.ok(passed(j));
  assert.equal(j.status, "review");
  assert.equal(j.channel, "Blog");
  assert.equal(advance(s), false);
  apply(s, { ...act, op: "save", body: "Nowy\nTekst" });
  assert.equal(j.flow.phase, "audit");
  assert.equal(passed(j), false);
  assert.throws(() => apply(s, act));
});
test("Incomplete assessment or three rejections block progression", () => {
  let c = chain();
  c.reply("100%");
  assert.equal(c.j.status, "blocked");
  c = chain();
  for (let i = 0; i < 3; i++) {
    c.reply(c.score(8));
    if (i < 2) c.reply("Dane https://example.com/a");
  }
  assert.equal(c.j.status, "blocked");
  assert.equal(passed(c.j), false);
});
test("Only admin can load first-party LKM assets, strip query and external URLs", async () => {
  fake(initial(), (url, opts) => {
    assert.match(url, /lkm_studio_assets/);
    assert.equal(opts.headers.Authorization, "Bearer admin");
    return json(
      [
        "/assets/test.jpeg?q=secret",
        "https://others.invalid/assets/test.jpeg",
        "javascript:bad",
      ].map((image_url, id) => ({ image_url, id })),
    );
  });
  const get = (token) =>
    api(
      new Request("https://test?catalog=lkm", { headers: req(token).headers }),
    );
  assert.equal((await get("user")).status, 403);
  assert.deepEqual(
    (await (await get("admin")).json()).images.map((x) => x.url),
    ["https://lilkangoomedia.com/assets/test.jpeg"],
  );
});
test("Custom consultants pass notes in order using frozen instructions, audit and owner still mandatory",()=>{
  const {s,b}=setup();
  s.draftSource="chatgpt";
  const bot=(key,prompt,route=[])=>apply(s,{op:"bot",brand:b.id,key,prompt,base:"seo",name:"Cyprus editor",route});
  bot("research","Use first party sources");
  bot("web","Traffic notes");
  bot("audit","Check the title");
  bot("","Write in Polish",["web","leads"]);
  const k=Object.keys(b.team).find(n=>n.startsWith("bot-"));
  const request={op:"delegate",brand:b.id,brief:"Travel tips",parts:[k+":Blog"],batch:crypto.randomUUID()};
  apply(s,request);
  const j=s.jobs[0];
  assert.match(j.brief,/Use first party sources/);
  bot("web","Different instructions");
  const send=body=>{
    Object.assign(j,{body,status:"review",engine:"ChatGPT",rev:j.rev+1});
    assert(advance(s,b.id));
  };
  const verdict=JSON.stringify({checks:Array(10).fill(true),reasons:Array(10).fill("Detailed reasoning"),critical:false,note:"Verified.",sources:["https://example.org/a"]});
  send("Fact https://example.org/a");
  send(verdict);
  assert.equal(j.agent,"web");
  assert.match(j.brief,/Traffic notes/);
  assert(!j.brief.includes("Different instructions"));
  send("First note");
  assert.equal(j.agent,"leads");
  assert.match(j.brief,/First note/);
  send("Second note");
  assert.match(j.brief,/Second note/);
  assert.equal(j.agent,"seo");
  assert.match(j.brief,/Write in Polish/);
  send("Tytuł\nTreść");
  assert.match(j.brief,/Check the title/);
  assert(!passed(j));
  send(verdict);
  assert(passed(j));
  assert.equal(j.status,"review");
  assert.equal(j.flow.phase,"owner");
  assert.equal(j.body,"Tytuł\nTreść");
  assert.throws(()=>bot(k,"loop",[k]));
  assert.throws(()=>bot(k,"duplicate",["web","web"]));
  assert.throws(()=>bot("verify","skip",["leads"]));
  assert.throws(()=>apply(s,{...request,brand:s.brands[0].id,batch:crypto.randomUUID()}));
  assert.throws(()=>apply(s,{op:"bot",brand:b.id,key:"__proto__",prompt:"bad"}));
  assert.throws(()=>apply(s,{op:"new",brand:b.id,agent:"content",bot:k,channel:"Brief",brief:"wrong role"}));
  const other=apply(s,{op:"new",brand:b.id,agent:"seo",bot:k,channel:"Blog",brief:"Next"});
  assert.equal(other.flow.writer.id,k);
  assert.equal(other.flow.consultants[0].prompt,"Different instructions");
});
test("Parallel consultation joins out of order, respects STOP and retains audit",()=>{
 const {s,b}=setup();
 s.draftSource="chatgpt";
 const settings={op:"bot",brand:b.id,key:"seo",prompt:"Blog",route:["web","leads","local"],groups:[["web","leads"],["local"]]};
 assert.throws(()=>apply(s,{...settings,groups:[["web","web"]]}));
 apply(s,settings);
 const verdict=JSON.stringify({checks:Array(10).fill(true),reasons:Array(10).fill("Detailed reasoning"),critical:false,note:"Verified.",sources:["https://example.org/a"]});
 function send(j,body){
   Object.assign(j,{body,status:"review",engine:"ChatGPT",rev:j.rev+1});
   advance(s,b.id);
 }
 function begin(){
   apply(s,{op:"delegate",brand:b.id,brief:"Travel tips",parts:["seo:Blog"],batch:crypto.randomUUID()});
   const j=s.jobs[0];
   send(j,"Fact https://example.org/a");
   send(j,verdict);
   const kids=s.jobs.filter(x=>x.parentId===j.id);
   assert.equal(j.status,"joining");
   assert.deepEqual(kids.map(x=>x.agent),["web","leads"]);
   assert(kids.every(x=>x.manual && x.source==="manual" && x.status==="chat_wait" && !x.body));
   return [j,...kids];
 }
 const [j,a,c]=begin();
 send(c,"second");
 assert.equal(j.status,"joining");
 s.paused=true;
 send(a,"first");
 assert.equal(j.status,"joining");
 s.paused=false;
 advance(s,b.id);
 assert.deepEqual(j.flow.notes.map(x=>x.tekst),["first","second"]);
 assert.equal(j.agent,"local");
 assert.match(j.brief,/second/);
 send(j,"final note");
 assert.equal(j.agent,"seo");
 send(j,"Title\nArticle");
 assert.equal(j.agent,"audit");
 send(j,verdict);
 assert(passed(j));
 assert.equal(j.status,"review");
 const [p,x]=begin();
 send(x,"[SPRAWDŹ]");
 assert.equal(p.status,"blocked");
 apply(s,{op:"retryFlow",brand:b.id,id:p.id});
 assert.equal(p.status,"joining");
 apply(s,{op:"reject",brand:b.id,id:p.id});
 assert(!s.jobs.some(x=>x.parentId));
});

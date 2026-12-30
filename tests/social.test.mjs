import { test } from "node:test";
import assert from "node:assert/strict";
import { social, savedLinks, canSend } from "../lib/marketing/social.mjs";
import { publish } from "../lib/marketing/server.mjs";
import callback from "../netlify/functions/social-return.mjs";
process.env.MO_SOCIAL_KEY = "test-only-secret";
const brand = { id: "lkm" },
  rows = new Map();
async function db(path, method = "GET", body) {
  const key = new URL("https://test" + path).searchParams.get("slot");
  if (method === "POST") {
    rows.set(body.slot, body);
    return [body];
  }
  if (key === "like.link-*")
    return [...rows.values()].filter((r) => r.slot.startsWith("link-"));
  if (!key) return [];
  const id = key.slice(3),
    x = rows.get(id);
  if (!x) return [];
  if (method === "DELETE") rows.delete(id);
  if (method === "PATCH") rows.set(id, body);
  return [x];
}
const call = (channel, action, p = {}, b = brand) =>
  social(db, b, { channel, action, ...p }, {});
const setup = (c) =>
  call(c, "setup", {
    id: "client-id.example.org",
    secret: "example-secret",
    version: c === "LinkedIn" ? "202606" : "v24.0",
  });
async function login(c) {
  const { url, state, proof } = await call(c, "start");
  assert(!url.includes("example-secret"));
  const p = { ticket: state, code: "test", proof };
  const out = await call(c, "finish", p);
  await assert.rejects(call(c, "finish", p));
  assert(!JSON.stringify(out).includes("test-token"));
  await call(c, "choose", {
    ticket: out.ticket,
    account: out.accounts[0].id,
    proof,
  });
}
test("brand and nonce bound OAuth exchange, tokens never returned, GA4 report without user dimensions", async () => {
  await setup("GA4");
  const { state, proof } = await call("GA4", "start");
  await assert.rejects(
    call("GA4", "finish", { ticket: state, code: "x", proof }, { id: "other" }),
  );
  const next = await call("GA4", "start");
  await assert.rejects(
    call("GA4", "finish", { ticket: next.state, code: "x", proof: "wrong" }),
  );
  global.fetch = async (url, opt) => {
    if (url.includes("oauth2.googleapis.com"))
      return Response.json({
        refresh_token: "test-token",
        access_token: "test-token",
      });
    if (url.includes("accountSummaries"))
      return Response.json({
        accountSummaries: [
          {
            displayName: "A",
            propertySummaries: [
              { property: "properties/123", displayName: "A1" },
            ],
          },
        ],
      });
    assert(
      url.startsWith(
        "https://analyticsdata.googleapis.com/v1beta/properties/123:",
      ),
    );
    const dimension = JSON.parse(opt.body).dimensions?.[0].name;
    return Response.json({
      rows: [
        {
          metricValues: [{ value: "9" }],
          dimensionValues: [
            { value: dimension === "date" ? "20261101" : "/blog" },
          ],
        },
      ],
    });
  };
  await login("GA4");
  assert(!JSON.stringify([...rows.values()]).includes("test-token"));
  const report = await call("GA4", "stats");
  assert.equal(report.values["Aktywni • 30 min"], 9);
  assert.equal(report.pages[0][0], "/blog");
  await assert.rejects(call("GA4", "stats", {}, { id: "other" }));
  const view = JSON.stringify(await call("GA4", "list"));
  assert(!view.includes("test-token") && !view.includes("example-secret"));
  await call("GA4", "disconnect");
  await assert.rejects(call("GA4", "stats"));
});
test("approved version must postdate the connected account; disconnect blocks dispatch", async () => {
  await setup("Facebook");
  const channel = "Facebook";
  global.fetch = async (url) => {
    if (url.includes("oauth/access_token"))
      return Response.json({ access_token: "test-token" });
    if (url.includes("me/permissions"))
      return Response.json({
        data: [
          "pages_show_list",
          "pages_read_engagement",
          "pages_manage_posts",
        ].map((permission) => ({ permission, status: "granted" })),
      });
    if (url.includes("me/accounts"))
      return Response.json({
        data: [
          {
            id: "123",
            name: "Test",
            tasks: ["CREATE_CONTENT"],
            access_token: "test-token",
          },
        ],
      });
    assert.equal(url, "https://graph.facebook.com/v24.0/123/feed");
    return Response.json({ id: "test" });
  };
  await login(channel);
  const links = await savedLinks(db),
    j = {
      channel,
      body: "test",
      rev: 2,
      approvedRev: 2,
      approved: "2020-01-01",
    };
  assert(!canSend(links, brand, j));
  process.env.MO_PUBLISH = "on";
  await assert.rejects(publish(brand, j, links));
  j.approved = "2099-01-01";
  assert.equal((await publish(brand, j, links)).id, "test");
  await call(channel, "disconnect");
  assert(!canSend(await savedLinks(db), brand, j));
});
test("fixed callback, no user-controlled redirect", async () => {
  const r = await callback(
    new Request(
      "https://test/?state=hello&code=abc&redirect=https://example.com",
    ),
  );
  assert.equal(r.status, 303);
  assert.equal(
    new URL(r.headers.get("location")).origin,
    "https://lilkangoomedia.com",
  );
  assert(!r.headers.get("location").includes("example.com"));
});
test("LinkedIn company mode lists approved admin pages only and stores a brand-scoped organization", async () => {
  const c = "LinkedIn";
  await setup(c);
  const { state, proof, url } = await call(c, "start", { organization: true });
  assert.equal(
    new URL(url).searchParams.get("scope"),
    "r_organization_admin w_organization_social",
  );
  global.fetch = async (url, opt) => {
    if (url.includes("accessToken"))
      return Response.json({ access_token: "test-token", expires_in: 3600 });
    if (url.includes("organizationAcls"))
      return Response.json({
        elements: ["APPROVED", "REVOKED"].map((state, i) => ({
          organization: "urn:li:organization:" + i,
          role: "ADMINISTRATOR",
          state,
        })),
      });
    return Response.json({ localizedName: "Example" });
  };
  const result = await call(c, "finish", {
    ticket: state,
    code: "test",
    proof,
  });
  assert.deepEqual(result.accounts, [
    { id: "urn:li:organization:0", label: "Example" },
  ]);
  await call(c, "choose", {
    ticket: result.ticket,
    account: result.accounts[0].id,
    proof,
  });
  const links = await savedLinks(db);
  assert.equal(links.get("link-lkm-LinkedIn").id, "urn:li:organization:0");
  assert(!links.has("link-other-LinkedIn"));
});
test("LinkedIn reporting is scoped to one company, never uses publishing consent", async () => {
  const c="LinkedStats";
  await setup("LinkedIn");
  const {url}=await call(c,"start");
  assert.equal(new URL(url).searchParams.get("scope"),"rw_organization_admin");
  const org="urn:li:organization:42";
  global.fetch=async (url,opt)=>{
    if(url.includes("accessToken")) return Response.json({access_token:"test-token",expires_in:3600});
    if(url.includes("organizationAcls")) return Response.json({elements:[{organization:org,role:"ADMINISTRATOR",state:"APPROVED"}]});
    if(url.includes("/organizations/")) return Response.json({localizedName:"Test"});
    assert(url.includes("organizationPageStatistics?q=organization&organization="+encodeURIComponent(org)));
    assert.equal(opt.headers["LinkedIn-Version"],"202606");
    const start=Number(url.match(/start:(\d+)/)[1]);
    return Response.json({elements:[org,"urn:li:organization:43"].map((organization,i)=>({organization,timeRange:{start},totalPageStatistics:{views:{allPageViews:{pageViews:i?99:12}}}}))});
  };
  await login(c);
  const a=await call(c,"stats");
  assert.equal(a.series.length,1);
  assert.equal(a.series[0][1],12);
  assert(a.partial);
  await assert.rejects(call(c,"stats",{}, {id:"other"}));
});

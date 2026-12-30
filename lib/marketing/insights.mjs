import { utc, clock } from "../../assets/lkm-v3/office-model.mjs";
import { check } from "./core.mjs";
const env = process.env;
async function get(url, opts = {}) {
  const response = await fetch(url, {
    ...opts,
    redirect: "error",
    signal: AbortSignal.timeout(7000),
  });
  check(response.ok, "Raport HTTP " + response.status);
  return response.json();
}
export async function totals(b, prefix, source) {
  const now = clock(Date.now()),
    from = utc(now.slice(0, 7) + "-01T00:00");
  const key = (k) => env[prefix + k];
  if (source === "crm" && b.id === "lkm") {
    const count = async (path) => {
      const secret = env.SUPABASE_SERVICE_ROLE_KEY;
      const r = await fetch(
        env.SUPABASE_URL +
          "/rest/v1/" +
          path +
          "&select=id&created_at=gte." +
          encodeURIComponent(from),
        {
          method: "HEAD",
          headers: {
            apikey: secret,
            ...(secret.startsWith("sb_")
              ? {}
              : { Authorization: "Bearer " + secret }),
            Prefer: "count=exact",
          },
          signal: AbortSignal.timeout(4500),
        },
      );
      const total = r.headers.get("content-range")?.split("/")[1];
      check(r.ok && /^\d+$/.test(total), "Brak wyniku CRM");
      return Number(total);
    };
    const [inquiries, bookings] = await Promise.all([
      count("contact_leads?archived_at=is.null"),
      count("lkm_booking_confirmations?state=eq.confirmed"),
    ]);
    return { inquiries, bookings };
  }
  if (source === "meta") {
    const account = key("META_AD_ACCOUNT"),
      token = key("META_AD_TOKEN");
    check(
      /^\d+$/.test(account) && token && env.META_VERSION,
      "Brak konfiguracji Meta Ads",
    );
    const r = await get(
      "https://graph.facebook.com/" +
        env.META_VERSION +
        "/act_" +
        account +
        "/insights?date_preset=this_month&level=campaign&fields=campaign_id,campaign_name,account_currency,spend,clicks&limit=100",
      { headers: { Authorization: "Bearer " + token } },
    );
    check(Array.isArray(r.data) && !r.paging?.next, "Niepełna lista kampanii");
    return r.data.map((x) => ({
      id: x.campaign_id,
      name: x.campaign_name,
      spend: Number(x.spend),
      currency: x.account_currency,
      clicks: Number(x.clicks),
    }));
  }
  check(source === "google");
  const customer = key("GOOGLE_CUSTOMER"),
    manager = key("GOOGLE_MANAGER");
  check(
    /^\d+$/.test(customer) &&
      key("GOOGLE_REFRESH") &&
      env.GOOGLE_CLIENT_ID &&
      env.GOOGLE_CLIENT_SECRET &&
      env.GOOGLE_DEVELOPER_TOKEN &&
      /^v\d+$/.test(env.GOOGLE_ADS_VERSION),
    "Brak konfiguracji Google Ads",
  );
  const auth = await get("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      refresh_token: key("GOOGLE_REFRESH"),
      grant_type: "refresh_token",
    }),
  });
  const r = await get(
    "https://googleads.googleapis.com/" +
      env.GOOGLE_ADS_VERSION +
      "/customers/" +
      customer +
      "/googleAds:search",
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + auth.access_token,
        "developer-token": env.GOOGLE_DEVELOPER_TOKEN,
        "content-type": "application/json",
        ...(manager ? { "login-customer-id": manager } : {}),
      },
      body: JSON.stringify({
        query:
          "SELECT customer.currency_code, campaign.id, campaign.name, metrics.cost_micros, metrics.clicks FROM campaign WHERE segments.date DURING THIS_MONTH",
      }),
    },
  );
  check(!r.nextPageToken, "Niepełna lista kampanii");
  return (r.results || []).map((x) => ({
    id: x.campaign.id,
    name: x.campaign.name,
    spend: Number(x.metrics.costMicros || 0) / 1e6,
    currency: x.customer.currencyCode,
    clicks: Number(x.metrics.clicks || 0),
  }));
}

const root = "https://analyticsdata.googleapis.com/v1beta/";
export const google = (c) => c === "GA4" || c === "Business";
export const analytics = ["GA4", "Business", "PageStats", "InstaStats", "LinkedStats"];
async function data(url, token, body) {
  const res = await fetch(url, {
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    method: body ? "POST" : "GET",
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(7000),
    redirect: "error",
  });
  if (!res.ok)
    throw Error(
      "Brak raportu (" +
        res.status +
        "). Sprawdź dostęp, zakres zgód i usługę API.",
    );
  try {
    return await res.json();
  } catch {
    throw Error("Nieprawidłowy raport.");
  }
}
async function pages(url, key, t) {
  const list = [];
  for (let n = 0; n < 10; n++) {
    const result = await data(url.href, t);
    list.push(...(result[key] || []));
    if (!result.nextPageToken) break;
    url.searchParams.set("pageToken", result.nextPageToken);
  }
  return list;
}
export async function resources(c, t) {
  const auth = { token: t.refresh_token };
  if (!auth.token || !t.access_token)
    throw Error("Zaloguj się ponownie i udziel zgody na odczyt raportów.");
  if (c === "GA4") {
    const accounts = await pages(
      new URL(
        "https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=200",
      ),
      "accountSummaries",
      t.access_token,
    );
    return accounts.flatMap((a) =>
      (a.propertySummaries || [])
        .filter((p) => /^properties\/\d+$/.test(p.property))
        .map((p) => ({
          ...auth,
          id: p.property,
          label: a.displayName + " / " + p.displayName,
        })),
    );
  }
  const accounts = await pages(
    new URL("https://mybusinessaccountmanagement.googleapis.com/v1/accounts"),
    "accounts",
    t.access_token,
  );
  const sets = await Promise.all(
    accounts
      .filter((a) => /^accounts\/\d+$/.test(a.name))
      .map(async (a) => {
        const list = await pages(
          new URL(
            "https://mybusinessbusinessinformation.googleapis.com/v1/" +
              a.name +
              "/locations?readMask=name,title,storeCode&pageSize=100",
          ),
          "locations",
          t.access_token,
        );
        return list.map((p) => ({
          ...auth,
          id: p.name,
          label: a.accountName + " / " + p.title + " " + (p.storeCode || ""),
        }));
      }),
  );
  return sets.flat().filter((p) => /^locations\/\d+$/.test(p.id));
}
const day = (n) =>
  new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
const metric = (row, i = 0) =>
  row?.metricValues?.[i]?.value == null
    ? null
    : Number(row.metricValues[i].value);
export async function report(c, x, t) {
  if (c === "LinkedStats") {
    if (!/^urn:li:organization:\d+$/.test(x.id)) throw Error("Wybierz firmę LinkedIn");
    const end = Date.parse(day(0)), start = end - 7 * 86400000;
    const url = "https://api.linkedin.com/rest/organizationPageStatistics?q=organization&organization=" +
      encodeURIComponent(x.id) + "&timeIntervals=(timeRange:(start:" + start + ",end:" + end + "),timeGranularityType:DAY)";
    const res = await fetch(url, {
      headers: { Authorization: "Bearer " + t, "LinkedIn-Version": x.version,
        "X-Restli-Protocol-Version": "2.0.0" },
      redirect: "error", signal: AbortSignal.timeout(7000)
    });
    if (!res.ok) throw Error("LinkedIn HTTP " + res.status + " • sprawdź wersję API i dostęp administratora");
    const points = new Map();
    for (const row of (await res.json()).elements || []) {
      const ms = row.timeRange?.start, count = row.totalPageStatistics?.views?.allPageViews?.pageViews;
      if (row.organization === x.id && Number.isFinite(ms) && ms >= start && ms < end &&
          Number.isSafeInteger(count) && count >= 0)
        points.set(new Date(ms).toISOString().slice(0,10), count);
    }
    const series = [...points].sort(([a],[b]) => a.localeCompare(b));
    return { series, unit: "Odsłony strony firmy • UTC", partial: series.length !== 7,
      values: { "Odsłony • dostępne dni": series.length ? series.reduce((n,[,v]) => n+v,0) : null,
        "Dni z danymi": series.length } };
  }
  if (c === "GA4") {
    const range = {
        dateRanges: [{ startDate: "7daysAgo", endDate: "yesterday" }],
      },
      views = [{ name: "screenPageViews" }],
      url = root + x.id;
    const requests = [
      data(url + ":runRealtimeReport", t, {
        metrics: [{ name: "activeUsers" }],
      }),
      data(url + ":runReport", t, {
        ...range,
        metrics: [...views, { name: "sessions" }, { name: "activeUsers" }],
      }),
      data(url + ":runReport", t, {
        ...range,
        dimensions: [{ name: "pagePath" }],
        metrics: views,
        orderBys: [{ metric: { metricName: "screenPageViews" }, desc: true }],
        limit: "10",
      }),
      data(url + ":runReport", t, {
        ...range,
        dimensions: [{ name: "date" }],
        metrics: views,
        orderBys: [{ dimension: { dimensionName: "date" } }],
      }),
      data(url + ":runReport", t, {
        dateRanges: [{ startDate: "14daysAgo", endDate: "8daysAgo" }],
        metrics: views,
      }),
    ];
    const results = await Promise.allSettled(requests);
    if (results.every((r) => r.status === "rejected")) throw results[0].reason;
    const [now, week, paths, days, prior] = results.map((r) => r.value?.rows);
    const rows = (paths || []).filter(
      (r) =>
        /^\/[\p{L}\d_./-]{0,130}$/u.test(r.dimensionValues[0].value) &&
        !/(?:admin|account|reset|profile|checkout|token|private|user|[0-9]{6,}|[0-9a-f]{12,})/i.test(
          r.dimensionValues[0].value,
        ),
    );
    return {
      values: {
        "Aktywni • 30 min": metric(now?.[0]),
        Odsłony: metric(week?.[0]),
        Sesje: metric(week?.[0], 1),
        "Aktywni • 7 dni": metric(week?.[0], 2),
        "Odsłony tydzień wcześniej": metric(prior?.[0]),
      },
      pages: rows
        .slice(0, 5)
        .map((r) => [r.dimensionValues[0].value, metric(r)]),
      series: (days || []).map((r) => [r.dimensionValues[0].value, metric(r)]),
      unit: "Odsłony",
      partial: results.some((r) => r.status === "rejected"),
    };
  }
  if (c === "Business") {
    const params = new URLSearchParams(),
      names = {
        WEBSITE_CLICKS: "Kliknięcia strony",
        CALL_CLICKS: "Kliknięcia telefonu",
        BUSINESS_DIRECTION_REQUESTS: "Trasy dojazdu",
      };
    Object.keys(names).forEach((n) => params.append("dailyMetrics", n));
    for (const [k, n] of [
      ["start_date", 7],
      ["end_date", 1],
    ])
      day(n)
        .split("-")
        .forEach((v, i) =>
          params.set(
            "dailyRange." + k + "." + ["year", "month", "day"][i],
            String(Number(v)),
          ),
        );
    const result = await data(
      "https://businessprofileperformance.googleapis.com/v1/" +
        x.id +
        ":fetchMultiDailyMetricsTimeSeries?" +
        params,
      t,
    );
    const values = {};
    for (const group of result.multiDailyMetricTimeSeries || [])
      for (const m of group.dailyMetricTimeSeries || []) {
        const points = m.timeSeries?.datedValues || [];
        if (names[m.dailyMetric] && points.length)
          values[names[m.dailyMetric]] = points.reduce(
            (s, p) => s + Number(p.value || 0),
            0,
          );
      }
    return { values };
  }
  const ig = c === "InstaStats",
    unit = ig ? "Zasięg dzienny" : "Interakcje z postami",
    measure = ig ? "reach" : "page_post_engagements";
  const res = await data(
    "https://graph.facebook.com/" +
      x.version +
      "/" +
      x.id +
      "/insights?metric=" +
      measure +
      "&period=day&since=" +
      day(7) +
      "&until=" +
      day(0),
    x.token,
  );
  const series = (res.data?.[0]?.values || [])
    .filter((p) => Number.isFinite(p.value))
    .map((p) => [p.end_time.slice(0, 10), p.value]);
  return {
    values: { "Ostatni odczyt dzienny": series.at(-1)?.[1] ?? null },
    series,
    unit,
  };
}

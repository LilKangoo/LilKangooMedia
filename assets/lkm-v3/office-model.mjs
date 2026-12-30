export const roles = {
  manager: ["Marketing Manager", "Strategia, priorytety i kalendarz"],
  content: ["Content Creator", "Posty, newslettery i podpisy"],
  seo: ["Blog & SEO", "Artykuły, metadane i linkowanie"],
  design: ["Creative Designer", "Kompozycja, logo i hasła"],
  video: ["Video Producer", "Scenariusz i plan montażu Reels"],
  ads: ["Ads Manager", "Meta i Google Ads, odbiorcy, warianty, limity"],
  leads: ["Lead Research", "Kwalifikacja firm i propozycje kontaktu"],
  web: ["Analityk stron", "GA4, najczęściej czytane strony i blogi"],
  social: ["Analityk social media", "Zasięg i interakcje w social media"],
  local: ["Analityk lokalny", "Widoczność firmy i działania w Google"],
  analytics: ["Analytics", "Wyniki, koszty i rekomendacje"],
};
export const channels = ["Facebook", "Instagram", "LinkedIn", "Blog", "Brief"];
export const modes = [
  "Ręczny",
  "Planowanie",
  "Automatyczny z akceptacją",
  "Autonomiczny",
];
export const clock = (d) =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Nicosia",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(new Date(d))
    .replace(" ", "T");
export function utc(s) {
  if (
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(s) ||
    !Number.isFinite(Date.parse(s + "Z"))
  )
    throw Error("Sprawdź datę");
  const candidates = [3, 2]
    .map((n) => Date.parse(s + "Z") - n * 3600000)
    .filter((t) => clock(t) === s);
  if (candidates.length !== 1) throw Error("Zmień godzinę • zmiana czasu");
  return new Date(candidates[0]).toISOString();
}
export const plus = (day, n) =>
  new Date(Date.parse(day + "T12:00Z") + n * 86400000)
    .toISOString()
    .slice(0, 10);
export const week = (day) =>
  plus(day, -((new Date(day + "T12:00Z").getUTCDay() + 6) % 7));
export function stats(s, b, day) {
  const rows = s.jobs.filter((j) => j.brand === b.id),
    month = day.slice(0, 7);
  const sum = (d) =>
    rows.reduce(
      (n, j) =>
        n +
        (j.charges || [])
          .filter((c) => c.day.startsWith(d))
          .reduce((a, c) => a + c.cost, 0),
      0,
    );
  const metrics = s.metrics.filter(
    (m) => m.brand === b.id && m.day.startsWith(month),
  );
  const total = (k) =>
    metrics.some((m) => m[k] != null)
      ? metrics.reduce((a, m) => a + (m[k] || 0), 0)
      : null;
  return {
    day: sum(day),
    month: sum(month),
    prepared: rows.filter((j) => j.body).length,
    published: rows.filter((j) => j.status === "published").length,
    review: rows.filter((j) => j.status === "review").length,
    visits: total("visits"),
    sales: total("sales"),
    leads: total("leads"),
    spend: total("spend"),
    revenue: total("revenue"),
  };
}

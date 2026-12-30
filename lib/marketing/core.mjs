import {
  roles,
  channels,
  modes,
  clock,
  utc,
  plus,
  week,
  stats,
} from "../../assets/lkm-v3/office-model.mjs";
const id = () => crypto.randomUUID();
export function check(ok, msg = "Sprawdź dane") {
  if (!ok) throw Error(msg);
}
const clean = (v, n = 2500) => {
  check(typeof v === "string" && v.length <= n);
  return v.trim();
};
function brand(key, name, site, products) {
  return {
    id: key,
    name,
    site,
    products,
    logo: "",
    colors: "",
    description: "",
    audience: "",
    languages: "PL, EN",
    tone: "przyjazny",
    links: "",
    ending: "Napisz do nas lub odwiedź nasz profil.",
    daily: 0,
    monthly: 0,
    ads: 0,
    mode: modes[2],
    channels: ["Facebook"],
    hour: "10:00",
    every: 2,
    horizon: 7,
    auto: false,
  };
}
export function initial() {
  const ce = brand(
    "cypruseye",
    "CyprusEye",
    "https://cypruseye.com",
    "Wynajem samochodów, wycieczki, transfery, zakwaterowanie, atrakcje Cypru, przewodniki, oferty partnerów",
  );
  ce.ending =
    "📩 Napisz do nas wiadomość prywatną lub odwiedź naszą stronę CyprusEye i WakacjeCypr, którą znajdziesz na naszym profilu.";
  return {
    paused: true,
    brands: [
      ce,
      brand(
        "lkm",
        "LilKangooMedia",
        "https://lilkangoomedia.com",
        "Fotografia, film, reklama, eventy, strony internetowe, marketing",
      ),
      brand(
        "kangoo",
        "Kangoo.one",
        "https://kangoo.one",
        "Zamówienia QR, restauracje, takeaway, rezerwacje, panel właściciela",
      ),
    ],
    jobs: [],
    media: [],
    metrics: [],
    leads: [],
    log: [],
    seen: [],
    report: false,
    reportTime: "18:00",
  };
}
export function audit(s, event, brand = "", job = "") {
  s.log.unshift({ at: new Date().toISOString(), event, brand, job });
}
const money = (x) => {
  check(Number.isFinite(x) && x >= 0 && x <= 1000000);
  return x;
};
const validTime = (x) => /^([01]\d|2[0-3]):[0-5]\d$/.test(x);
export function make(s, b, p) {
  const { agent, channel } = p;
  check(Object.hasOwn(roles, agent) && channels.includes(channel));
  check(
    channel === "Brief" || b.channels.includes(channel),
    "Włącz kanał w ustawieniach",
  );
  check(
    channel === "Brief" ||
      (agent === "seo"
        ? channel === "Blog"
        : agent === "content" && channel !== "Blog"),
    "Wybierz Brief dla tego zadania",
  );
  const brief = clean(p.brief || ""),
    body = clean(p.body || "", 30000);
  check(brief || body);
  const j = {
    id: id(),
    brand: b.id,
    agent,
    channel,
    brief,
    body,
    at: p.at ? utc(p.at) : "",
    media: "",
    status: body
      ? "review"
      : s.draftSource === "chatgpt"
        ? "chat_wait"
        : "queued",
    rev: 1,
    charges: [],
    tries: 0,
    created: new Date().toISOString(),
  };
  if (p.media && body && channel === "Brief") {
    check(s.media.some((m) => m.brand === b.id && m.key === p.media));
    j.media = p.media;
  }
  if (body) j.preparedAt = j.created;
  s.jobs.unshift(j);
  audit(s, "Utworzono • " + agent, b.id, j.id);
  return j;
}
export function plan(s, b, n, day, brief = "", limit = Infinity) {
  check([7, 14, 30].includes(n));
  let count = 0;
  for (let i = 1; i <= n && count < limit; i++) {
    const date = plus(day, i);
    if ((Date.parse(date + "T00:00Z") / 86400000) % b.every) continue;
    for (const channel of b.channels) {
      if (count >= limit) break;
      const at = date + "T" + b.hour;
      let when;
      try {
        when = utc(at);
      } catch {
        audit(s, "Pominięto zmianę czasu " + at, b.id);
        continue;
      }
      if (
        s.jobs.some(
          (j) => j.brand === b.id && j.channel === channel && j.at === when,
        )
      )
        continue;
      const topics = b.products.split(",").map((t) => t.trim());
      make(s, b, {
        agent: channel === "Blog" ? "seo" : "content",
        channel,
        brief:
          brief ||
          "Temat: " +
            topics[
              Math.floor(Date.parse(date) / 86400000 / b.every) % topics.length
            ] +
            " • " +
            date,
        at,
      });
      count++;
    }
  }
  return count;
}
export function validate(j, b) {
  check(j.body && j.status === "review", "Wymagany szkic");
  if (j.channel !== "Brief") {
    check(j.at && Date.parse(j.at) > Date.now(), "Wybierz przyszły termin");
    check(b.channels.includes(j.channel));
  }
  if (j.channel !== "Brief")
    check(
      !/\[SPRAWDŹ\]/i.test(j.body),
      "Uzupełnij dane oznaczone do sprawdzenia",
    );
  if (j.channel === "Facebook") {
    check(
      !/(?:https?:|www\.|[\p{L}\d-]+\.[a-z]{2,}\b)/iu.test(j.body),
      "Facebook • usuń link",
    );
    check(!b.ending || j.body.endsWith(b.ending), "Dodaj zakończenie marki");
  }
  if (j.channel === "Instagram") check(j.media, "Dodaj zdjęcie JPEG");
  if (j.channel === "Blog")
    check(
      j.body.includes("\n") && j.body.split("\n")[0].length <= 160,
      "Tytuł w pierwszym wierszu, następnie artykuł",
    );
}
export function apply(s, p) {
  if (p.op === "pause") {
    s.paused = !!p.value;
    audit(s, s.paused ? "STOP" : "Wznowiono");
    return;
  }
  if (p.op === "report") {
    check(validTime(p.time));
    s.report = !!p.enabled;
    s.reportTime = p.time;
    audit(s, "Ustawienia raportu");
    return;
  }
  let b = s.brands.find((x) => x.id === p.brand);
  if (p.op === "brand") {
    if (!b) {
      check(!p.brand);
      b = brand(id(), "", "", "");
      s.brands.push(b);
    }
    const a = p.data;
    for (const k of [
      "name",
      "site",
      "products",
      "colors",
      "description",
      "audience",
      "languages",
      "tone",
      "links",
      "ending",
      "logo",
    ])
      b[k] = clean(a[k]);
    check(
      b.name &&
        b.products &&
        new URL(b.site).protocol === "https:" &&
        (!b.logo || new URL(b.logo).protocol === "https:"),
    );
    check(
      validTime(a.hour) &&
        [7, 14, 30].includes(a.horizon) &&
        Number.isInteger(a.every) &&
        a.every >= 1 &&
        a.every <= 7 &&
        modes.includes(a.mode),
    );
    b.channels = channels.slice(0, 4).filter((c) => a.channels.includes(c));
    check(b.channels.length);
    for (const k of ["daily", "monthly", "ads"]) b[k] = money(a[k]);
    Object.assign(b, {
      mode: a.mode,
      hour: a.hour,
      every: a.every,
      horizon: a.horizon,
      auto: !!a.auto,
      lastPlan: "",
    });
    audit(
      s,
      "Zapis marki • AI " +
        b.daily +
        "/" +
        b.monthly +
        " € • reklamy " +
        b.ads +
        " €",
      b.id,
    );
    return;
  }
  check(b, "Brak marki");
  if (p.op === "new") return make(s, b, p);
  if (p.op === "plan")
    return plan(
      s,
      b,
      p.days,
      clock(Date.now()).slice(0, 10),
      clean(p.brief || ""),
    );
  if (p.op === "media") {
    check(
      /^[0-9a-f-]{36}$/.test(p.key) && !s.media.some((m) => m.key === p.key),
    );
    s.media.unshift({
      brand: b.id,
      key: p.key,
      name: clean(p.name),
      type: clean(p.type, 80),
    });
  } else if (p.op === "lead") {
    const site = new URL(clean(p.site));
    check(site.protocol === "https:");
    const host = site.hostname.replace(/^www\./, "");
    check(
      !s.leads.some((l) => l.brand === b.id && l.host === host),
      "Firma już istnieje",
    );
    s.leads.push({ brand: b.id, host, name: clean(p.name), site: site.href });
  } else if (p.op === "metrics") {
    const m = {
      brand: b.id,
      day: clean(p.day, 10),
      campaign: clean(p.campaign, 120),
    };
    utc(m.day + "T12:00");
    check(
      m.campaign &&
        !s.metrics.some(
          (x) =>
            x.brand === b.id && x.day === m.day && x.campaign === m.campaign,
        ),
      "Podaj unikalną kampanię i dzień",
    );
    for (const k of ["visits", "sales", "leads", "spend", "revenue"])
      m[k] = p[k] == null ? null : money(p[k]);
    s.metrics.push(m);
  } else {
    const jobs =
      p.op === "week"
        ? s.jobs.filter(
            (j) =>
              j.brand === b.id &&
              j.status === "review" &&
              j.channel !== "Brief" &&
              j.at &&
              week(clock(j.at).slice(0, 10)) === p.week,
          )
        : s.jobs.filter((j) => j.brand === b.id && j.id === p.id);
    check(jobs.length, "Brak szkiców");
    for (const j of jobs) {
      check(
        [
          "review",
          "approved",
          "queued",
          "failed",
          "blocked",
          "chat_wait",
        ].includes(j.status),
        "Zadanie zablokowane",
      );
      if (["approve", "week"].includes(p.op)) {
        check(p.verified === true);
        validate(j, b);
        j.status = "approved";
        j.approved = new Date().toISOString();
        j.approvedRev = j.rev;
      } else if (p.op === "reject") {
        j.status = "rejected";
      } else if (p.op === "save") {
        check(["review", "approved", "chat_wait"].includes(j.status));
        if (j.status === "chat_wait") {
          j.preparedAt = new Date().toISOString();
          j.engine = "manual";
        }
        const m = s.media.find((m) => m.key === p.media && m.brand === b.id);
        check(
          !p.media ||
            (m &&
              (["Facebook", "Instagram"].includes(j.channel)
                ? m.type === "image/jpeg"
                : j.channel === "Brief")),
          "Do FB/IG wybierz JPEG, pozostałe publikacje są tekstowe",
        );
        j.body = clean(p.body, 30000);
        check(j.body);
        j.media = p.media || "";
        j.at = p.at ? utc(p.at) : "";
        j.rev++;
        delete j.error;
        j.status = "review";
        delete j.approvedRev;
        delete j.approved;
      } else if (p.op === "redo") {
        check(!j.body || ["review", "approved"].includes(j.status));
        make(s, b, {
          ...j,
          body: "",
          brief: clean(p.brief || j.brief),
          at: j.at ? clock(j.at) : "",
        });
        j.status = "superseded";
      } else throw Error("Nieznana operacja");
      audit(s, p.op + " v" + j.rev, b.id, j.id);
    }
    return;
  }
  audit(s, p.op, b.id);
}

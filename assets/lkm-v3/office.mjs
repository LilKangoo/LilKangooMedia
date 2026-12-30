import { room } from "./office-scene.mjs";
import { roles, channels, modes, clock, week, stats } from "./office-model.mjs";
const $ = (q) => document.querySelector(q),
  root = $("#office"),
  modal = $("dialog"),
  out = $("output");
let state,
  v,
  b,
  settings,
  tab = "Biuro",
  timer,
  selected = "lkm",
  newBrand = false;
const esc = (x) =>
  String(x ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const btn = (a, t, k = "", cls = "") =>
  '<button type="button" class="' +
  cls +
  '" data-act="' +
  a +
  '" data-key="' +
  esc(k) +
  '">' +
  esc(t) +
  "</button>";
const input = (k, t, x = "", type = "text") =>
  "<label>" +
  esc(t) +
  '<input name="' +
  k +
  '" type="' +
  type +
  '" ' +
  (type === "number" ? 'min="0" step="any" ' : "") +
  'value="' +
  esc(x) +
  '"></label>';
const area = (k, t, x = "") =>
  "<label>" +
  esc(t) +
  '<textarea name="' +
  k +
  '">' +
  esc(x) +
  "</textarea></label>";
const select = (k, t, arr, x) =>
  "<label>" +
  t +
  '<select name="' +
  k +
  '">' +
  arr
    .map((a) => {
      let [val, name] = Array.isArray(a) ? a : [a, a];
      return (
        '<option value="' +
        esc(val) +
        '" ' +
        (val === x ? "selected" : "") +
        ">" +
        esc(name) +
        "</option>"
      );
    })
    .join("") +
  "</select></label>";
const box = (k, t, x) =>
  '<label><input name="' +
  k +
  '" type="checkbox" ' +
  (x ? "checked" : "") +
  "> " +
  esc(t) +
  "</label>";
const submit = (t) => '<button class="primary">' + t + "</button>";
const euro = (x) => (x == null ? "—" : Number(x).toFixed(4) + " €");
const jobs = () => state.jobs.filter((j) => j.brand === b.id);
const media = () => state.media.filter((m) => m.brand === b.id);
const status = {
  chat_wait: "Czeka na ChatGPT",
  queued: "W kolejce",
  running: "Generowanie",
  approved: "Zatwierdzono",
  review: "Do decyzji",
  published: "Opublikowano",
  sending: "Wysyłanie",
  blocked: "Blokada",
  failed: "Błąd",
  uncertain: "Sprawdź na platformie",
  rejected: "Odrzucono",
  superseded: "Zastąpiono",
};
function notice(msg) {
  clearTimeout(timer);
  out.textContent = msg;
  out.hidden = false;
  timer = setTimeout(() => (out.hidden = true), 6500);
}
async function api(p, query = "") {
  const token = await window.LKMStore.authenticatedToken();
  if (!token) throw Error("Zaloguj się jako administrator");
  const r = await fetch("/.netlify/functions/marketing" + query, {
    method: p ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: p ? JSON.stringify({ brand: b.id, v, ...p }) : undefined,
  });
  const data = await r.json();
  if (!r.ok) throw Error(data.error || "Błąd serwera");
  return data;
}
async function load() {
  settings = await api();
  state = settings.s;
  v = settings.v;
  b = state.brands.find((x) => x.id === selected) || state.brands[0];
  draw();
}
async function save(p) {
  await api(p);
  modal.close();
  newBrand = false;
  if (p.op === "new" || p.op === "plan") tab = "Kalendarz";
  await load();
  notice("Zapisano");
}
function popup(html) {
  modal.innerHTML =
    '<div class="row">' +
    btn("close", "Zamknij ×") +
    btn("pause", "STOP", "", "stop") +
    '</div><p class="warn" id="err"></p>' +
    html;
  modal.showModal();
}
const tiles = (o) =>
  '<div class="stats">' +
  Object.entries(o)
    .map(([k, x]) => "<div>" + esc(k) + "<b>" + esc(x ?? "—") + "</b></div>")
    .join("") +
  "</div>";
const cost = (j) => j.charges.reduce((a, c) => a + c.cost, 0);
const inChat = () => state.draftSource === "chatgpt";
function commandFor(list) {
  return (
    "Przygotuj prywatne szkice w AI Marketing Office dla marki " +
    b.name +
    " (ID " +
    b.id +
    "). Odczytaj z Supabase LilKangooMedia zadania chat_wait o ID " +
    list.map((j) => j.id).join(", ") +
    ". Zapisz wyniki w tych samych zadaniach jako review, bez płatnego API, bez akceptacji i bez publikacji. Pomiń zmienione zadania i respektuj STOP."
  );
}
function chatBox() {
  if (!inChat()) return "";
  const pending = jobs().filter((j) => j.status === "chat_wait");
  return (
    "<section><h3>ChatGPT · prywatne szkice</h3><p>Wybierz agenta i dodaj temat. Skopiuj polecenie do rozmowy ChatGPT z dostępem do Supabase. Po zapisaniu szkiców kliknij Odśwież. Panel sam nie wywołuje modelu.</p>" +
    (pending.length
      ? btn(
          "copy-chat",
          "Kopiuj polecenie • " + pending.length,
          "all",
          "primary",
        )
      : "") +
    "</section>"
  );
}
function office(a) {
  const all = jobs(),
    busy = all.filter((j) => ["running", "sending"].includes(j.status));
  return (
    tiles({
      "Do decyzji": a.review,
      "W kolejce": all.filter((j) => ["queued", "chat_wait"].includes(j.status))
        .length,
      Opublikowano: a.published,
      "AI / dziś ≈": euro(a.day),
      "AI / miesiąc ≈": euro(a.month) + " / " + b.monthly + " €",
      "Limit reklam": b.ads + " €",
    }) +
    room(roles, all, status, esc, state.paused, b.name) +
    chatBox() +
    busy.map(card).join("") +
    "<section><h2>Wymagają uwagi</h2>" +
    (all
      .filter((j) =>
        ["chat_wait", "review", "blocked", "failed", "uncertain"].includes(
          j.status,
        ),
      )
      .slice(0, 6)
      .map(card)
      .join("") || "Brak oczekujących decyzji") +
    "</section>"
  );
}
function card(j) {
  return (
    '<div class="strip"><small>' +
    esc(j.at ? clock(j.at).replace("T", " ") : "Bez daty") +
    " · " +
    j.channel +
    " · " +
    status[j.status] +
    " · v" +
    j.rev +
    "</small><p>" +
    esc((j.body || j.brief).slice(0, 135)) +
    '</p><div class="row">' +
    btn("job", "Otwórz " + j.id.slice(0, 8), j.id) +
    " ≈ " +
    euro(cost(j)) +
    ' <span class="warn">' +
    esc(j.error) +
    "</span></div></div>"
  );
}
function editor(j) {
  const can = ["review", "approved", "chat_wait"].includes(j.status);
  popup(
    "<h2>" +
      esc(roles[j.agent][0]) +
      " · " +
      j.channel +
      "</h2>" +
      card(j) +
      (j.status === "chat_wait"
        ? btn("copy-chat", "Kopiuj polecenie do ChatGPT", j.id, "primary")
        : "") +
      (j.engine === "ChatGPT"
        ? "<small>Źródło • rozmowa ChatGPT</small>"
        : "") +
      "<p>" +
      esc(j.brief) +
      "</p>" +
      (can
        ? '<form id="edit" data-id="' +
          j.id +
          '">' +
          area("body", "Treść • " + j.channel, j.body) +
          (j.channel === "Facebook" ? "<p>" + esc(b.ending) + "</p>" : "") +
          input(
            "at",
            "Europe/Nicosia",
            j.at ? clock(j.at) : "",
            "datetime-local",
          ) +
          select(
            "media",
            "Załącznik",
            [["", "Brak"], ...media().map((m) => [m.key, m.name])],
            j.media,
          ) +
          '<div id="preview"></div>' +
          submit("Zapisz jako szkic") +
          "</form>"
        : "<pre>" + esc(j.body) + "</pre>") +
      '<p>Akceptacja dotyczy zapisanej wersji. Sprawdź fakty, prawa, kanał i datę.</p><div class="row">' +
      (j.status === "review"
        ? btn("approve", "Zatwierdź v" + j.rev, j.id, "primary")
        : "") +
      ([
        "review",
        "approved",
        "failed",
        "blocked",
        "queued",
        "chat_wait",
      ].includes(j.status)
        ? (j.status === "chat_wait"
            ? ""
            : btn(
                "redo",
                inChat() ? "Zleć nową wersję" : "Generuj ponownie",
                j.id,
              )) + btn("reject", "Odrzuć", j.id)
        : "") +
      "</div><pre>" +
      esc(JSON.stringify({ wynik: j.receipt, koszty: j.charges }, null, 2)) +
      "</pre>",
  );
  if (can && j.media) guard(() => preview(j.media));
}
function agent(key) {
  const opts =
    key === "content"
      ? b.channels.filter((c) => c !== "Blog")
      : key === "seo"
        ? b.channels.filter((c) => c === "Blog")
        : [];
  popup(
    "<h2>" +
      roles[key][0] +
      "</h2>" +
      (key === "manager" && b.id === "lkm"
        ? btn("portfolio-plan", "Plan z portfolio • 0 €", "", "primary") +
          "<p>Reguły i gotowe teksty. Jeden wewnętrzny plan dziennie, bez publikacji.</p>"
        : "") +
      "<p>" +
      roles[key][1] +
      " • " +
      jobs().filter((j) => j.agent === key).length +
      " zadań • ≈ " +
      euro(
        jobs()
          .filter((j) => j.agent === key)
          .reduce((a, j) => a + cost(j), 0),
      ) +
      ' • Brief pozostaje wewnętrzny. Projektanci AI przygotowują tekstowe wytyczne.</p><form id="new"><input type="hidden" name="agent" value="' +
      key +
      '">' +
      select("channel", "Kanał", [...opts, "Brief"]) +
      area("brief", "Polecenie dla AI") +
      input("at", "Termin • Europe/Nicosia", "", "datetime-local") +
      "<details><summary>Własna treść bez kosztu API</summary>" +
      area("body", "Wklej gotowy szkic, aby pominąć AI") +
      "</details>" +
      (inChat()
        ? "<p>Bez API. Po dodaniu zadania skopiuj polecenie z biura lub kalendarza do rozmowy ChatGPT.</p>"
        : "") +
      submit("Dodaj zadanie") +
      "</form><h3>Historia</h3>" +
      jobs()
        .filter((j) => j.agent === key)
        .map(card)
        .join(""),
  );
}
function calendar() {
  const rows = jobs().sort((x, y) => (x.at || "z").localeCompare(y.at || "z"));
  let prev = "";
  return (
    '<section><form id="plan"><div class="row">' +
    select("days", "Horyzont w dniach", [7, 14, 30], b.horizon) +
    input("brief", "Opcjonalny temat") +
    submit("Przygotuj plan") +
    btn("agent", "+ Post", "content") +
    btn("agent", "+ Artykuł", "seo") +
    "</div></form><p>Europe/Nicosia · co " +
    b.every +
    " dni o " +
    b.hour +
    " · " +
    b.channels.join(", ") +
    "</p></section>" +
    rows
      .map((j) => {
        const w = j.at ? week(clock(j.at).slice(0, 10)) : "Bez daty";
        const head =
          w !== prev
            ? '<div class="row"><h3>' +
              (j.at ? "Tydzień od " : "") +
              w +
              "</h3>" +
              (j.at ? btn("week", "Przejrzyj tydzień", w) : "") +
              "</div>"
            : "";
        prev = w;
        return head + card(j);
      })
      .join("")
  );
}
function brandForm() {
  const x = newBrand
    ? { channels: ["Facebook"], hour: "10:00", every: 2, mode: modes[2] }
    : b;
  return (
    '<section><form id="brand"><h2>' +
    (newBrand ? "Nowa marka" : esc(b.name)) +
    '</h2><div class="grid">' +
    Object.entries({
      name: "Nazwa",
      site: "Strona HTTPS",
      logo: "Logo HTTPS",
      colors: "Kolory",
      languages: "Języki",
      tone: "Ton",
      audience: "Odbiorcy",
    })
      .map(([k, t]) => input(k, t, x[k]))
      .join("") +
    "</div>" +
    area("description", "Opis i zweryfikowane fakty", x.description) +
    area("products", "Oferta • tematy oddziel przecinkiem", x.products) +
    area("links", "Linki ofertowe", x.links) +
    (x.id === "lkm" ? btn("portfolio", "Dodaj publiczne galerie LKM") : "") +
    area("ending", "Zakończenie Facebooka", x.ending) +
    '<div class="row">' +
    channels
      .slice(0, 4)
      .map((c) =>
        box("ch", c, x.channels.includes(c)).replace(
          'name="ch"',
          'name="ch" value="' + c + '"',
        ),
      )
      .join("") +
    '</div><div class="grid">' +
    select("mode", "Tryb", modes, x.mode) +
    select("horizon", "Dni", [7, 14, 30], x.horizon) +
    input("every", "Co ile dni (1–7)", x.every, "number") +
    input("hour", "Godzina", x.hour, "time") +
    input("daily", "AI € / dzień", x.daily || 0, "number") +
    input("monthly", "AI € / miesiąc", x.monthly || 0, "number") +
    input("ads", "Plan reklam € / miesiąc", x.ads || 0, "number") +
    "</div>" +
    box("auto", "Codziennie uzupełniaj plan", x.auto) +
    "<p>Publikacja tylko w dwóch ostatnich trybach, po akceptacji. Reklamy wyłącznie w formie propozycji.</p>" +
    submit("Zapisz markę") +
    "</form></section>"
  );
}
function reports(a) {
  const metrics = {
    visits: "Wizyty",
    leads: "Zapytania",
    sales: "Pozyskani klienci",
    spend: "Wydatki €",
    revenue: "Przychód €",
  };
  return (
    '<section><h2>Odczyt za bieżący miesiąc</h2><div class="row">' +
    (b.id === "lkm" ? btn("source", "CRM LilKangooMedia", "crm") : "") +
    btn("source", "Meta Ads", "meta") +
    btn("source", "Google Ads", "google") +
    '</div><div id="results"></div><p>Dane źródłowe są oddzielone od ręcznych pomiarów. CRM nie przypisuje rezerwacji do reklam.</p></section><h2>Bieżący miesiąc • dane wprowadzone ręcznie</h2>' +
    tiles({
      ...Object.fromEntries(Object.entries(metrics).map(([k, t]) => [t, a[k]])),
    }) +
    state.metrics
      .filter((m) => m.brand === b.id)
      .map(
        (m) =>
          "<article>" +
          esc(m.day + " · " + m.campaign) +
          " · CPL " +
          euro(m.leads && m.spend != null ? m.spend / m.leads : null) +
          " · CAC " +
          euro(m.sales && m.spend != null ? m.spend / m.sales : null) +
          " · przychód " +
          euro(m.revenue) +
          "</article>",
      )
      .join("") +
    '<section><form id="metrics"><p>Wpisz tylko udokumentowane wyniki przypisane do kampanii. Puste pola oznaczają brak danych.</p><div class="grid">' +
    input("day", "Dzień", "", "date") +
    input("campaign", "ID kampanii / organic") +
    Object.entries(metrics)
      .map(([k, t]) => input(k, t, "", "number"))
      .join("") +
    "</div>" +
    submit("Dodaj pomiar") +
    '</form></section><section><h2>Kontakty biznesowe</h2><form id="lead">' +
    input("name", "Firma") +
    input("site", "Publiczne źródło HTTPS") +
    submit("Dodaj firmę") +
    "</form>" +
    state.leads
      .filter((l) => l.brand === b.id)
      .map((l) => "<p>" + esc(l.name + " • " + l.host) + "</p>")
      .join("") +
    btn("agent", "Przygotuj kontakt", "leads") +
    "</section>"
  );
}
function integrations() {
  const c = settings.config[b.id];
  return (
    "<section><h2>Konfiguracja serwerowa</h2><p>Wykrycie zmiennych nie potwierdza uprawnień. Sekrety ustaw w Netlify Functions. Prefiks marki: " +
    c.prefix +
    "</p>" +
    (inChat()
      ? "<p>ChatGPT • tryb na żądanie. Wywołania płatnego API są wyłączone.</p>"
      : "<p>Model • " +
        esc(settings.model || "—") +
        " · " +
        esc(settings.provider || "brak dostawcy") +
        " · łączny limit 5 € miesięcznie. Wycena szacunkowa zawiera zapas na przeliczenie waluty i kredytów.</p>") +
    Object.entries({
      ...(inChat() ? {} : { AI: settings.ai }),
      WhatsApp: settings.wa,
      ...c,
    })
      .filter(([k]) => k !== "prefix")
      .map(
        ([k, x]) =>
          '<div class="strip">' +
          k +
          " • " +
          (x ? "konfiguracja obecna" : "brak konfiguracji") +
          "</div>",
      )
      .join("") +
    '<p>Facebook • PAGE_ID, PAGE_TOKEN<br>Instagram • IG_ID, PAGE_TOKEN<br>LinkedIn • LI_AUTHOR, LI_TOKEN<br>Blog • tylko LilKangooMedia<br>Meta Ads • META_AD_ACCOUNT, META_AD_TOKEN<br>Google Ads • GOOGLE_CUSTOMER, GOOGLE_REFRESH, GOOGLE_MANAGER (opcjonalnie)</p><p>Globalne • GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_DEVELOPER_TOKEN, GOOGLE_ADS_VERSION, MO_WORKER, OPENAI_API_KEY, MO_MODEL, MO_INPUT_EUR_M, MO_OUTPUT_EUR_M, META_VERSION, LI_VERSION, WA_TOKEN, WA_VERIFY, WA_OWNER, WA_PHONE_ID, META_APP_SECRET, WA_TEMPLATE, WA_LANG</p><form id="report">' +
    box(
      "enabled",
      "Raport WhatsApp • możliwa opłata za szablon",
      state.report,
    ) +
    input("time", "Europe/Nicosia", state.reportTime, "time") +
    submit("Zapisz raport") +
    "</form></section>"
  );
}
function library() {
  return (
    '<section><h2>Prywatne oryginały</h2><input id="upload" type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,audio/mpeg" multiple><p>Do 50 MiB na plik. Zdjęcia i wideo możesz przygotować lokalnie w przeglądarce.</p>' +
    btn("studio", "Otwórz montaż") +
    '<div class="grid">' +
    media()
      .map(
        (m) =>
          "<article>" +
          esc(m.name) +
          "<br>" +
          btn("preview", "Podgląd", m.key) +
          "</article>",
      )
      .join("") +
    "</div></section>"
  );
}
function draw() {
  const a = stats(state, b, clock(Date.now()).slice(0, 10));
  const tabs = {
    Biuro: () => office(a),
    Kalendarz: calendar,
    Media: library,
    Wyniki: () => reports(a),
    Marka: brandForm,
    Integracje: integrations,
    Historia: () =>
      state.log
        .filter((l) => !l.brand || l.brand === b.id)
        .map(
          (l) =>
            '<div class="strip">' +
            esc(clock(l.at) + " · " + l.event + " " + l.job.slice(0, 8)) +
            "</div>",
        )
        .join(""),
  };
  root.innerHTML =
    "<header><div><small>LKM / " +
    (state.paused ? "STOP" : "KOLEJKA OTWARTA") +
    ' · NICOSIA</small><h1>AI Marketing Office</h1></div><div class="row">' +
    select(
      "brandPick",
      "",
      state.brands.map((x) => [x.id, x.name]),
      b.id,
    ) +
    btn("add", "+ Marka") +
    btn("reload", "Odśwież") +
    btn(
      state.paused ? "resume" : "pause",
      state.paused ? "Wznów" : "STOP • wszystkie",
      "",
      "stop",
    ) +
    "</div></header><nav>" +
    Object.keys(tabs)
      .map((t) => btn("tab", t, t, t === tab ? "on" : ""))
      .join("") +
    '</nav><p class="warn">' +
    (!settings.publish ? "Tylko szkice • publikowanie zablokowane. " : "") +
    (!settings.worker ? "Harmonogram wyłączony. " : "") +
    (inChat()
      ? "ChatGPT na żądanie • API wyłączone. "
      : !settings.ai
        ? "Brak konfiguracji AI. "
        : "") +
    (inChat()
      ? ""
      : a.day >= b.daily || a.month >= b.monthly
        ? "Limit AI • modele płatne wyłączone. "
        : a.day >= b.daily * 0.8 || a.month >= b.monthly * 0.8
          ? "Wykorzystano ≥80% budżetu AI. "
          : "") +
    (b.ads === 0 ? "Reklamy 0 € • organicznie" : "") +
    "</p>" +
    tabs[tab]();
}
const urls = new Set();
modal.onclose = () => {
  if (modal.open) return;
  urls.forEach((u) => URL.revokeObjectURL(u));
  urls.clear();
  modal.innerHTML = "";
};
async function storage(key, file) {
  const cfg = window.LKM_CONFIG;
  const res = await fetch(
    cfg.SUPABASE_URL +
      "/storage/v1/object/" +
      (file ? "" : "authenticated/") +
      "lkm-marketing/" +
      b.id +
      "/" +
      key,
    {
      method: file ? "POST" : "GET",
      headers: {
        apikey: cfg.SUPABASE_ANON_KEY,
        Authorization: "Bearer " + (await window.LKMStore.authenticatedToken()),
        ...(file ? { "Content-Type": file.type } : {}),
      },
      body: file,
    },
  );
  if (!res.ok) throw Error("Storage HTTP " + res.status);
  if (file) return;
  const url = URL.createObjectURL(await res.blob());
  urls.add(url);
  return url;
}
async function upload(file) {
  if (file.size > 52428800) throw Error("Przekroczono 50 MiB");
  const key = crypto.randomUUID();
  await storage(key, file);
  await api({ op: "media", name: file.name, key, type: file.type });
  await load();
  return key;
}
async function preview(key) {
  const el = $("#preview");
  if (!el) return;
  el.replaceChildren();
  const m = media().find((x) => x.key === key);
  if (!m) return;
  const item = document.createElement(
    m.type.startsWith("image")
      ? "img"
      : m.type.startsWith("video")
        ? "video"
        : "audio",
  );
  item.controls = true;
  el.append(item);
  item.src = await storage(key);
}
function studio() {
  const assets = media().filter((m) => !m.type.startsWith("audio"));
  popup(
    '<h2>Studio • nowa kopia</h2><form id="studio">' +
      assets
        .map((m) =>
          box("clip", m.name, false).replace(
            'name="clip"',
            'name="clip" value="' + m.key + '"',
          ),
        )
        .join("") +
      select("format", "Format", ["1080x1350", "1080x1920", "1080x1080"]) +
      input("title", "Napis") +
      select("logo", "Logo z biblioteki", [
        ["", "Brak"],
        ...assets
          .filter((m) => m.type.startsWith("image"))
          .map((m) => [m.key, m.name]),
      ]) +
      select("music", "Własna muzyka z licencją", [
        ["", "Bez muzyki"],
        ...media()
          .filter((m) => m.type.startsWith("audio"))
          .map((m) => [m.key, m.name]),
      ]) +
      input("seconds", "Czas filmu w sekundach (3–30)", 20, "number") +
      select("kind", "Eksport", ["JPEG", "Wideo"]) +
      submit("Przygotuj podgląd") +
      '</form><canvas hidden></canvas><div id="render"></div>',
  );
}
async function render(f) {
  const keys = f.getAll("clip"),
    movie = f.get("kind") === "Wideo",
    seconds = Number(f.get("seconds"));
  if (!keys.length || keys.length > 12 || seconds < 3 || seconds > 30)
    throw Error("Wybierz 1–12 materiałów i 3–30 sekund");
  const canvas = $("canvas"),
    ctx = canvas.getContext("2d"),
    target = $("#render");
  const [w, h] = f.get("format").split("x").map(Number);
  canvas.width = w;
  canvas.height = h;
  canvas.hidden = false;
  target.textContent = "Przygotowuję…";
  async function source(key) {
    const type = media()
      .find((m) => m.key === key)
      .type.split("/")[0];
    const el = document.createElement(type === "image" ? "img" : type);
    el.muted = true;
    el.playsInline = true;
    el.loop = true;
    await new Promise((ok, no) => {
      el[type === "image" ? "onload" : "onloadeddata"] = ok;
      el.onerror = () => no(Error("Nieobsługiwany format"));
      storage(key)
        .then((u) => (el.src = u))
        .catch(no);
    });
    return el;
  }
  const clips = await Promise.all(
      (movie ? keys : keys.slice(0, 1)).map(source),
    ),
    logo = f.get("logo") ? await source(f.get("logo")) : null;
  function paint(el) {
    const x = el.videoWidth || el.naturalWidth,
      y = el.videoHeight || el.naturalHeight,
      r = Math.max(w / x, h / y);
    ctx.drawImage(el, (w - x * r) / 2, (h - y * r) / 2, x * r, y * r);
    if (logo)
      ctx.drawImage(logo, 52, 55, 175, (175 * logo.height) / logo.width);
    if (f.get("title")) {
      const g = ctx.createLinearGradient(0, h - 420, 0, h);
      g.addColorStop(0, "transparent");
      g.addColorStop(1, "#000d");
      ctx.fillStyle = g;
      ctx.fillRect(0, h - 420, w, 420);
      ctx.fillStyle = "white";
      ctx.font = "bold 62px system-ui";
      ctx.fillText(f.get("title"), 55, h - 155, w - 110);
    }
  }
  paint(clips[0]);
  let blob;
  if (!movie)
    blob = await new Promise((ok) => canvas.toBlob(ok, "image/jpeg", 0.94));
  else {
    const mime = ["video/mp4", "video/webm"].find((t) =>
      MediaRecorder.isTypeSupported(t),
    );
    if (!mime) throw Error("Brak obsługi nagrywania");
    const stream = canvas.captureStream(25),
      chunks = [];
    let ac, music;
    try {
      if (f.get("music")) {
        ac = new AudioContext();
        await ac.resume();
        music = await source(f.get("music"));
        music.muted = false;
        const dest = ac.createMediaStreamDestination();
        ac.createMediaElementSource(music).connect(dest);
        stream.addTrack(dest.stream.getAudioTracks()[0]);
        await music.play();
      }
      const recorder = new MediaRecorder(stream, {
        mimeType: mime,
        videoBitsPerSecond: 5500000,
      });
      recorder.ondataavailable = (e) => chunks.push(e.data);
      const done = new Promise((ok, no) => {
        recorder.onstop = ok;
        recorder.onerror = no;
      });
      recorder.start();
      const start = performance.now();
      let last;
      while (performance.now() - start < seconds * 1000 && modal.open) {
        const i = Math.min(
            clips.length - 1,
            Math.floor(
              ((performance.now() - start) * clips.length) / (seconds * 1000),
            ),
          ),
          el = clips[i];
        if (last !== el) {
          last?.pause?.();
          await el.play?.();
          last = el;
        }
        paint(el);
        await new Promise((ok) => setTimeout(ok, 40));
      }
      recorder.stop();
      await done;
      blob = new Blob(chunks, { type: mime });
    } finally {
      clips.forEach((x) => x.pause?.());
      music?.pause();
      await ac?.close();
      stream.getTracks().forEach((t) => t.stop());
    }
  }
  if (!target.isConnected || !blob?.size) return;
  const url = URL.createObjectURL(blob);
  urls.add(url);
  const file = new File(
    [blob],
    "LKM-" + Date.now() + "." + blob.type.split("/")[1],
    { type: blob.type },
  );
  target.innerHTML =
    (movie ? '<video controls src="' + url + '"></video>' : "") +
    '<p><a download="' +
    file.name +
    '" href="' +
    url +
    '">Pobierz kopię</a></p><button id="keep">Zapisz i skieruj do akceptacji</button>';
  $("#keep").onclick = () =>
    guard(async () => {
      const key = await upload(file);
      await api({
        op: "new",
        agent: movie ? "video" : "design",
        channel: "Brief",
        brief: "Kontrola materiału",
        body: file.name,
        media: key,
      });
      modal.close();
      tab = "Kalendarz";
      await load();
    });
}
async function guard(fn) {
  try {
    await fn();
  } catch (e) {
    if (modal.open) $("#err").textContent = e.message;
    else notice(e.message);
  }
}
document.addEventListener("change", (e) =>
  guard(async () => {
    const el = e.target;
    if (el.name === "brandPick") {
      selected = el.value;
      newBrand = false;
      b = state.brands.find((x) => x.id === selected);
      draw();
    }
    if (el.name === "media") await preview(el.value);
    if (el.id === "upload") {
      for (const file of [...el.files]) await upload(file);
      notice("Dodano do biblioteki");
    }
  }),
);
document.addEventListener("click", (e) =>
  guard(async () => {
    const el = e.target.closest("[data-act]");
    if (!el) return;
    const { act: a, key: k } = el.dataset;
    if (a === "copy-chat") {
      const items = jobs().filter(
        (j) => j.status === "chat_wait" && (k === "all" || j.id === k),
      );
      if (!items.length) return;
      const cmd = commandFor(items);
      try {
        await navigator.clipboard.writeText(cmd);
        if (modal.open)
          $("#err").textContent =
            "Skopiowano. Wklej polecenie do rozmowy ChatGPT.";
        else notice("Skopiowano. Wklej polecenie do rozmowy ChatGPT.");
      } catch {
        popup(area("command", "Skopiuj i wklej do rozmowy ChatGPT", cmd));
      }
      return;
    }
    if (a === "close") modal.close();
    if (a === "reload") await load();
    if (a === "tab" || a === "add") {
      newBrand = a === "add";
      tab = newBrand ? "Marka" : k;
      draw();
    }
    if (a === "portfolio-plan") {
      await save({ op: a });
      const j = jobs().find((x) => x.engine === "portfolio-v1");
      if (j) editor(j);
    }
    if (a === "agent") agent(k);
    if (a === "job") editor(jobs().find((j) => j.id === k));
    if (a === "preview") {
      popup('<div id="preview"></div>');
      await preview(k);
    }
    if (a === "portfolio") {
      const links = $("[name=links]"),
        data = await api(null, "?portfolio");
      links.value = [
        ...new Set((links.value + "\n" + data.links).trim().split("\n")),
      ].join("\n");
    }
    if (a === "source") {
      const panel = $("#results");
      panel.textContent = "Pobieranie…";
      try {
        const r = await api(null, "?source=" + k + "&brand=" + b.id);
        panel.innerHTML =
          k === "crm"
            ? tiles({
                "Niearchiwalne zapytania": r.inquiries,
                "Potwierdzone rezerwacje": r.bookings,
              })
            : r
                .map(
                  (x) =>
                    "<p>" +
                    esc(
                      x.id +
                        " • " +
                        x.name +
                        " • " +
                        x.spend +
                        " " +
                        x.currency +
                        " • kliknięcia " +
                        x.clicks,
                    ) +
                    "</p>",
                )
                .join("") || "Brak raportowanych kampanii";
      } catch (e) {
        panel.textContent = e.message;
      }
    }
    if (a === "studio") studio();
    if (
      a === "pause" ||
      (a === "resume" &&
        confirm(
          settings.publish
            ? "Wznowić generowanie i zatwierdzone publikacje wszystkich marek?"
            : "Wznowić przygotowanie szkiców? Publikacja pozostanie wyłączona.",
        ))
    )
      await save({ op: "pause", value: a === "pause" });
    if (a === "redo" && !jobs().find((j) => j.id === k).brief) {
      const brief = prompt("Podaj nowe polecenie AI");
      if (brief) await save({ op: a, id: k, brief });
      return;
    }
    if (a === "redo" || a === "reject") {
      if (
        confirm(
          a === "redo"
            ? inChat()
              ? "Zastąpić szkic zadaniem do wykonania w rozmowie ChatGPT?"
              : "Zastąpić zadanie nowym wywołaniem AI?"
            : "Odrzucić?",
        )
      )
        await save({ op: a, id: k });
    }
    if (a === "approve") {
      const j = jobs().find((j) => j.id === k),
        f = new FormData($("#edit"));
      if (
        f.get("body") !== j.body ||
        f.get("media") !== j.media ||
        f.get("at") !== (j.at ? clock(j.at) : "")
      )
        throw Error("Najpierw zapisz zmiany");
      if (
        confirm(
          "Potwierdzasz fakty, załącznik i termin dla " +
            b.name +
            " • " +
            j.channel +
            "?",
        )
      )
        await save({ op: a, id: k, verified: true });
    }
    if (a === "week") {
      const list = jobs().filter(
        (j) =>
          j.at &&
          j.status === "review" &&
          j.channel !== "Brief" &&
          week(clock(j.at).slice(0, 10)) === k,
      );
      popup(
        "<h2>Akceptacja tygodnia • " +
          list.length +
          "</h2>" +
          list
            .map(
              (j) =>
                "<article>" +
                esc(j.channel + " • " + clock(j.at)) +
                "<pre>" +
                esc(j.body) +
                "</pre><p>" +
                esc(media().find((m) => m.key === j.media)?.name) +
                "</p></article>",
            )
            .join("") +
          (list.length
            ? btn("batch", "Zatwierdź wszystkie po sprawdzeniu", k, "primary")
            : "Brak szkiców"),
      );
    }
    if (
      a === "batch" &&
      confirm("Sprawdzono wszystkie treści, zdjęcia i terminy?")
    )
      await save({ op: "week", week: k, verified: true });
  }),
);
document.addEventListener("submit", (e) => {
  e.preventDefault();
  const form = e.target,
    f = new FormData(form),
    p = Object.fromEntries(f),
    op = form.id;
  const submitter = e.submitter;
  if (submitter) submitter.disabled = true;
  guard(async () => {
    if (op === "studio") return render(f);
    if (op === "brand") {
      for (const k of ["daily", "monthly", "ads", "every", "horizon"])
        p[k] = Number(p[k]);
      return save({
        op,
        brand: newBrand ? "" : b.id,
        data: { ...p, channels: f.getAll("ch") },
      });
    }
    if (op === "metrics")
      for (const k of ["visits", "sales", "leads", "spend", "revenue"])
        p[k] = p[k] === "" ? null : Number(p[k]);
    if (op === "plan") p.days = Number(p.days);
    await save({ ...p, op: op === "edit" ? "save" : op, id: form.dataset.id });
  }).finally(() => {
    if (submitter) submitter.disabled = false;
  });
});
load().catch((e) => (root.textContent = "Panel niedostępny • " + e.message));
setInterval(() => {
  if (
    tab === "Biuro" &&
    !document.hidden &&
    !modal.open &&
    state &&
    !state.paused
  )
    guard(load);
}, 30000);

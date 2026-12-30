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
let requestId = 0;
async function load(background = false) {
  const id = ++requestId;
  const data = await api();
  if (
    id !== requestId ||
    (background &&
      (modal.open ||
        tab !== "Biuro" ||
        document.activeElement?.id === "findJob" ||
        data.v === v))
  )
    return;
  settings = data;
  state = settings.s;
  v = settings.v;
  b = state.brands.find((x) => x.id === selected) || state.brands[0];
  draw();
}
async function save(p) {
  await api(p);
  modal.close();
  newBrand = false;
  if (p.op === "new") {
    tab = "Biuro";
    lane = "active";
    roleFilter = search = "";
  }
  if (p.op === "plan") tab = "Kalendarz";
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
const cost = (j) => (j.charges || []).reduce((a, c) => a + c.cost, 0);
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
    "<section><h3>ChatGPT · prywatne szkice</h3><p>Zadania czekają w kolejce. Możesz też skopiować polecenie do ChatGPT. Panel sam nie uruchamia modelu.</p>" +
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
let lane = "active",
  search = "",
  roleFilter = "";
const stages = {
  review: ["Do decyzji", ["review"]],
  waiting: ["W kolejce", ["queued", "chat_wait", "running"]],
  issue: ["Problemy", ["blocked", "failed", "uncertain"]],
  ready: ["Zatwierdzone", ["approved", "sending"]],
  archive: ["Archiwum", ["published", "superseded", "rejected"]],
};
const active = (j) => !stages.archive[1].includes(j.status);
function issues(j) {
  const x = [],
    t = j.body || "";
  if (!t.trim()) x.push("Brak treści");
  if (/\[SPRAWDŹ\]/i.test(t)) x.push("Zweryfikuj oznaczone fakty");
  if (j.channel !== "Brief") {
    if (!(Date.parse(j.at) > Date.now())) x.push("Ustaw przyszły termin");
    if (!b.channels.includes(j.channel)) x.push("Kanał wyłączony");
  }
  if (j.channel === "Facebook") {
    if (/(?:https?:|www\.|[\p{L}\d-]+\.[a-z]{2,}\b)/iu.test(t))
      x.push("Usuń link");
    if (!b.ending || !t.endsWith(b.ending)) x.push("Sprawdź zakończenie marki");
  }
  if (
    j.channel === "Blog" &&
    (!t.split("\n")[0].trim() ||
      t.split("\n")[0].length > 160 ||
      !t.slice(t.indexOf("\n") + 1).trim() ||
      !t.includes("\n"))
  )
    x.push("Sprawdź tytuł i treść artykułu");
  if (j.channel === "Instagram" && !j.media) x.push("Dodaj zdjęcie");
  return x;
}
function checks(j) {
  if (j.status !== "review") return "";
  const x = issues(j);
  return (
    '<p class="' +
    (x.length ? "warn" : "ok") +
    '">' +
    esc(x.join(" · ") || "Format sprawdzony • potwierdź fakty ręcznie") +
    "</p>"
  );
}
function queue() {
  const list = jobs().filter(
    (j) =>
      (!roleFilter || j.agent === roleFilter) &&
      (lane === "active" ? active(j) : stages[lane][1].includes(j.status)) &&
      [j.brief, j.body, j.channel, j.id, roles[j.agent]?.[0]]
        .join(" ")
        .toLocaleLowerCase()
        .includes(search.trim().toLocaleLowerCase()),
  );
  return (
    list.map((j) => card(j)).join("") ||
    '<p class="empty">Brak zadań w tym widoku.</p>'
  );
}
function office(a) {
  const all = jobs();
  const buttons = Object.entries(stages)
    .map(
      ([id, [label, states]]) =>
        '<button type="button" data-act="lane" data-key="' +
        id +
        '" aria-pressed="' +
        (lane === id) +
        '"><span>' +
        label +
        "</span><strong>" +
        all.filter((j) => states.includes(j.status)).length +
        "</strong></button>",
    )
    .join("");
  return (
    '<section class="hub"><small>CENTRUM MARKI • ' +
    esc(b.name) +
    '</small><h2>Co dziś przygotujemy?</h2><div class="row">' +
    btn("agent", "+ Post", "content", "primary") +
    btn("agent", "Artykuł", "seo") +
    btn("agent", "Grafika", "design") +
    btn("agent", "Wideo", "video") +
    btn("tab", "Wszystkie role →", "Zespół") +
    '</div></section><div class="lanes">' +
    buttons +
    '</div><div class="desk"><section class="inbox"><div class="row"><h2>' +
    esc(
      roleFilter
        ? roles[roleFilter][0]
        : lane === "active"
          ? "Otwarte zadania"
          : stages[lane][0],
    ) +
    "</h2>" +
    btn("lane", "Wszystkie otwarte", "active") +
    '</div><input id="findJob" type="search" aria-label="Szukaj w zadaniach" placeholder="Szukaj tematu, treści, kanału lub agenta" value="' +
    esc(search) +
    '"><div id="resultsList">' +
    queue() +
    "</div></section><aside>" +
    "<section><small>WIEDZA MARKI</small><h3>" +
    esc(b.name) +
    "</h3><p>" +
    esc(b.audience || "Uzupełnij grupę odbiorców") +
    "</p>" +
    btn("tab", "Otwórz bazę wiedzy", "Wiedza") +
    "</section>" +
    "<section><small>KOSZTY AI • EUR</small><h3>" +
    euro(a.month) +
    " w tym miesiącu</h3><p>Dziś ≈ " +
    euro(a.day) +
    "<br>Limit miesięczny " +
    esc(b.monthly) +
    " €<br>Limit reklam " +
    esc(b.ads) +
    " €</p>" +
    btn("tab", "Wyniki i koszty", "Wyniki") +
    "</section>" +
    chatBox() +
    "</aside></div>"
  );
}
const colors = [
  "#54dac8",
  "#f798ce",
  "#bfa5ff",
  "#7aceff",
  "#ff9f87",
  "#ffcc79",
  "#b9e487",
  "#8eabff",
];
function avatar(i) {
  return `<svg aria-hidden="true" width="38" height="38" viewBox="0 0 40 40" style="color:${colors[i]}"><circle cx="20" cy="20" r="19" fill="#14171f" stroke="currentColor" stroke-opacity=".5"/><path d="M20 14V8m-9 12H7v5h5m16-5h5v5h-5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="20" cy="8" r="2" fill="currentColor"/><rect x="10" y="13" width="20" height="17" rx="${4 + (i % 4)}" fill="currentColor"/><rect x="13" y="17" width="14" height="8" rx="4" fill="#16181e"/><path d="M17 20v2m6-2v2" stroke="currentColor" stroke-width="2"/></svg>`;
}
const keys = Object.keys(roles);
function atlas() {
  let web = "",
    nodes = "";
  keys.forEach((key, i) => {
    const angle = (i * Math.PI) / 4 - Math.PI / 2,
      x = 50 + 28 * Math.cos(angle),
      y = 50 + 28 * Math.sin(angle);
    const own = jobs().filter((j) => j.agent === key && active(j));
    web += `<line x1="50" y1="50" x2="${x}" y2="${y}"/>`;
    own.slice(0, 20).forEach((j, n) => {
      const theta = angle + (((n * 7) % 11) - 5) * 0.056,
        r = 36 + (n % 4) * 2;
      const u = 50 + r * Math.cos(theta),
        v = 50 + r * Math.sin(theta);
      web += `<line x1="${x}" y1="${y}" x2="${u}" y2="${v}"/><circle cx="${u}" cy="${v}" r=".53" fill="${colors[i]}"/>`;
    });
    nodes += `<button type="button" class="orb" data-act="agent" data-key="${key}" style="left:${x}%;top:${y}%">${avatar(i)}<span>${esc(roles[key][0])} · ${own.length}</span></button>`;
  });
  return `<div class="atlas"><svg viewBox="0 0 100 100" aria-hidden="true" stroke="#adccff60" stroke-width=".15" fill="none"><circle cx="50" cy="50" r="45" stroke-dasharray=".22 1" stroke-width=".4"/><circle cx="50" cy="50" r="28"/>${web}</svg>${nodes}<button type="button" class="sun" data-act="facts">${esc(b.name)}</button></div>`;
}
function team() {
  const all = jobs(),
    groups = {
      Strategia: ["manager"],
      "Treści i produkcja": ["content", "seo", "design", "video"],
      Rozwój: ["leads", "ads", "analytics"],
    };
  return (
    "<h1>Agenci</h1><p>Wybierz rolę, sprawdź jej zadania lub przygotuj brief.</p>" +
    tiles({
      Role: keys.length,
      Otwarte: all.filter(active).length,
      "Do decyzji": all.filter((j) => j.status === "review").length,
      "W toku": all.filter((j) => ["running", "sending"].includes(j.status))
        .length,
      Opublikowane: all.filter((j) => j.status === "published").length,
    }) +
    '<div class="subnav">' +
    btn("tab", "Zespół", "Zespół", "on") +
    btn("tab", "Mapa", "Wiedza") +
    btn("lane", "Do decyzji", "review") +
    btn("lane", "Zadania", "active") +
    btn("tab", "Historia", "Historia") +
    "</div>" +
    Object.entries(groups)
      .map(
        ([label, ids]) =>
          '<h3 class="group">' +
          label +
          " · " +
          ids.length +
          '</h3><div class="roster">' +
          ids
            .map((key) => {
              const list = all.filter((j) => j.agent === key && active(j));
              return (
                "<article>" +
                avatar(keys.indexOf(key)) +
                "<div><b>" +
                esc(roles[key][0]) +
                "</b><p>" +
                esc(roles[key][1]) +
                "</p>" +
                btn("role", "Otwarte · " + list.length, key) +
                btn("agent", "Zleć ↗", key) +
                "</div></article>"
              );
            })
            .join("") +
          "</div>",
      )
      .join("") +
    "<details><summary>Widok biura</summary>" +
    room(roles, all, status, esc, state.paused, b.name) +
    "</details>" +
    '<form id="dock">' +
    select(
      "who",
      "",
      keys.map((key) => [key, roles[key][0]]),
      "content",
    ) +
    '<input name="request" aria-label="Treść zlecenia" placeholder="Napisz brief dla agenta…" maxlength="2500" required><button aria-label="Otwórz formularz zadania" class="primary">↑</button></form>'
  );
}
function knowledge() {
  const fields = {
    description: "Fakty",
    products: "Oferta",
    audience: "Odbiorcy",
    languages: "Języki",
    tone: "Ton",
    ending: "Zakończenie Facebooka",
    links: "Linki ofertowe",
  };
  return (
    "<h1>Wiedza marki</h1><p>Wybierz agenta lub kliknij nazwę marki, aby przejść do jej materiałów. Liczby pokazują otwarte zadania.</p>" +
    atlas() +
    '<section id="facts"><small>BAZA WIEDZY • ' +
    esc(b.name) +
    "</small><h2>Materiały źródłowe</h2>" +
    btn("tab", "Edytuj dane marki", "Marka", "primary") +
    '<div class="grid">' +
    Object.entries(fields)
      .map(
        ([key, label]) =>
          "<article><small>" +
          label +
          '</small><p class="facts">' +
          esc(b[key] || "[SPRAWDŹ]") +
          "</p></article>",
      )
      .join("") +
    '</div></section><section><h2>Biblioteka tematów</h2><p>Wybierz temat z oferty, aby przygotować brief. Zlecenie powstaje po zapisaniu formularza.</p><div class="row">' +
    topics()
      .map((t, i) => btn("idea", t, String(i)))
      .join("") +
    "</div></section><section><h2>Zatwierdzone i opublikowane materiały</h2>" +
    (jobs()
      .filter((j) => ["approved", "published"].includes(j.status))
      .map((j) => card(j))
      .join("") || "Brak materiałów") +
    "</section>"
  );
}
const topics = () => [
  ...new Set(
    (b.products || "")
      .split(/[,\n]/)
      .map((t) => t.trim())
      .filter(Boolean),
  ),
];
function card(j, compact = false) {
  return (
    '<div class="strip task"><small>' +
    esc(
      [
        status[j.status] || j.status,
        j.channel,
        roles[j.agent]?.[0],
        j.at ? clock(j.at).replace("T", " ") : "Bez daty",
      ].join(" · "),
    ) +
    "</small><p>" +
    esc((j.body || j.brief || "").slice(0, 160)) +
    "</p>" +
    checks(j) +
    '<div class="row">' +
    (compact ? "" : btn("job", "Otwórz", j.id)) +
    "<span>v" +
    esc(j.rev) +
    " · ≈ " +
    euro(cost(j)) +
    '</span><span class="warn">' +
    esc(j.error) +
    "</span></div></div>"
  );
}
document.addEventListener("input", (e) => {
  if (e.target.id === "findJob") {
    search = e.target.value;
    $("#resultsList").innerHTML = queue();
  }
});
function editor(j) {
  const can = ["review", "approved", "chat_wait"].includes(j.status);
  popup(
    "<h2>" +
      esc(roles[j.agent][0]) +
      " · " +
      esc(j.channel) +
      "</h2>" +
      card(j, true) +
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
          esc(j.id) +
          '">' +
          area("body", "Treść • " + esc(j.channel), j.body) +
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
        ? "<p>Bez płatnego API. Puste pole treści kieruje zadanie do kolejki ChatGPT.</p>"
        : "") +
      submit("Dodaj zadanie") +
      "</form><h3>Historia</h3>" +
      jobs()
        .filter((j) => j.agent === key)
        .map((j) => card(j))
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
    esc(b.channels.join(", ")) +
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
    Zespół: team,
    Wiedza: knowledge,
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
      "Aktywna marka",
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
    "</div></header><nav><b>◩　LKM Office</b>" +
    Object.keys(tabs)
      .map((t, i) =>
        btn(
          "tab",
          ["⊞", "◎", "✧", "▦", "▧", "◫", "⚙", "⇄", "◷"][i] + "　" + t,
          t,
          t === tab ? "on" : "",
        ),
      )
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
  const who = $("#dock select");
  if (who) who.setAttribute("aria-label", "Agent");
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
      lane = "active";
      roleFilter = search = "";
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
    if (a === "facts") return $("#facts").scrollIntoView();
    if (a === "lane" || a === "role") {
      tab = "Biuro";
      roleFilter = a === "role" ? k : "";
      lane = a === "lane" ? k : "active";
      search = "";
      draw();
      $(".lanes").scrollIntoView({ block: "start" });
      return;
    }
    if (a === "idea") {
      agent("content");
      $("#new [name=brief]").value =
        "Przygotuj post o ofercie: " +
        topics()[Number(k)] +
        ". Oprzyj się na faktach marki. Braki oznacz [SPRAWDŹ].";
      return;
    }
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
      window.scrollTo(0, 0);
      $("nav .on")?.scrollIntoView({ block: "nearest", inline: "nearest" });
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
    if (op === "dock") {
      agent(p.who);
      $("#new [name=brief]").value = p.request;
      return;
    }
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
    document.activeElement?.id !== "findJob" &&
    state &&
    !state.paused
  )
    guard(() => load(true));
}, 30000);

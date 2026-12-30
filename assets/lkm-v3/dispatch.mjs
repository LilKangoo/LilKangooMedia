// Local routing. A proposal is never a job until the owner submits it.
export const specialties = {
  content: "Przygotuj gotowy tekst posta i jedno wezwanie do działania.",
  seo: "Napisz artykuł z tytułem w pierwszym wierszu, zadbaj o SEO.",
  design: "Opisz kompozycję, kadry i napisy. Zaznacz brak renderu.",
  video:
    "Przygotuj scenariusz z czasem ujęć i planem montażu. Zaznacz brak renderu.",
  ads: "Podaj propozycje reklam bez uruchamiania kampanii i wydatków.",
  leads: "Określ grupy firm i przygotuj propozycję kontaktu bez wysyłania.",
  analytics: "Oceń wyniki, oddziel dane od hipotez. Oznacz braki [SPRAWDŹ].",
  web: "Oceń ruch na stronie i w blogu. Bez danych nie podawaj liczb.",
  social: "Oceń zasięgi i interakcje Meta i odsłony LinkedIn na podstawie dostępnych danych.",
  local: "Przeanalizuj dane Profilu Firmy w Google. Zaznacz brakujące dane.",
  manager: "Zaproponuj kolejność prac i kryteria oceny efektów.",
};
export function suggest(text, channels) {
  const t = text.toLowerCase(),
    out = [];
  const add = (agent, c = "Brief") =>
    out.push(agent + ":" + (channels.includes(c) ? c : "Brief"));
  const networks = [
    ["Facebook", /facebook|\bfb\b/],
    ["Instagram", /insta|\big\b/],
    ["LinkedIn", /linkedin/],
  ].filter(([, re]) => re.test(t));
  const stats = /anali|statyst|wynik|raport|zasięg|ruch na|ga4|insights/.test(
    t,
  );
  const campaign = /kampani|promocj|wyprom|campaign|launch/.test(t);
  if (
    /post|wpis|treś[ćc]|podpis|copywriting|caption|social media/.test(t) ||
    campaign ||
    (!stats && networks.length && !/rolk|reel|film|wideo/.test(t))
  ) {
    if (networks.length) networks.forEach(([n]) => add("content", n));
    else
      add(
        "content",
        channels.find((c) => c !== "Blog"),
      );
  }
  if (
    /artyku|blog|seo|article/.test(t) &&
    (!stats || /napisz|stwórz|przygotuj artyku|write/.test(t))
  )
    add("seo", "Blog");
  if (campaign || /\bgrafi|baner|karuzel|zdję|obraz|design|photo/.test(t))
    add("design");
  if (/wideo|video|reel|rolk|film|montaż|scenariusz/.test(t)) add("video");
  if (/reklam|\bads\b/.test(t)) add("ads");
  if (/lead|potencjaln|pozysk|prospect/.test(t)) add("leads");
  if (stats) {
    if (/ga4|stron|blog|analytics/.test(t)) add("web");
    if (/meta|facebook|insta|linkedin|social|zasięg/.test(t)) add("social");
    if (/wizytów|profil firmy|google business/.test(t)) add("local");
    if (!out.some((x) => /^(web|social|local):/.test(x))) add("analytics");
  }
  if (!out.length || /strateg|harmonogram|plan kampanii/.test(t))
    add("manager");
  return [...new Set(out)];
}
export const flowRoles = {
  research: ["Research", "Fakty i źródła"],
  verify: ["Weryfikator", "Kontrola źródeł"],
  write: ["Autor", "Gotowa treść"],
  audit: ["Audytor", "Ocena i poprawki"],
  owner: ["Ty", "Ostateczna decyzja"],
};

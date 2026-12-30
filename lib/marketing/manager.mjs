import { make, check, audit } from "./core.mjs";
import { clock, plus } from "../../assets/lkm-v3/office-model.mjs";

// Curated copy and rules, no external inference or publishing capability.
const plays = {
  products: [
    "Zdjęcia produktowe",
    "Wybierz z galerii ujęcie całego produktu i detal tego samego przedmiotu, jeśli oba są dostępne. Pokaż, jak zmienia się odbiór materiału i skali.",
    "What would your customer notice if they could pick up your product?\n\nThe texture of a surface. The finish on a clasp. The way the light catches an edge. A close-up can answer questions that a single catalogue shot leaves open.\n\nPlanning a product shoot in Cyprus? Send us a photo of one item and tell us where you want to use the images. We’ll suggest a starting point.",
  ],
  "video-portfolio": [
    "Produkcja filmowa",
    "Wybierz pionowy fragment z prawem do ponownego użycia. Pokaż usługę w pierwszych dwóch sekundach, następnie jeden szczegół i efekt końcowy.",
    "If we had just 15 seconds to show what you do, what would we film first?\n\nFor a restaurant, it might be the moment a dish leaves the kitchen. For a maker, the finishing touch before an order is packed.\n\nTell us what your business does and where you are in Cyprus. We’ll suggest an opening shot for your next video.",
  ],
  "graphic-design": [
    "Identyfikacja wizualna",
    "Zestaw dwa dopuszczone do publikacji zastosowania tej samej identyfikacji. Jeśli ich nie ma, pokaż jeden projekt i omów wybór typografii.",
    "Open your menu, your website and your latest social post side by side. Would a new customer know they all belong to the same business?\n\nIf one feels out of place, send us the three examples. We’ll help you decide where to start.",
  ],
  portraits: [
    "Portret biznesowy",
    "Wybierz portret z odpowiednią zgodą. Pokaż jego zastosowanie na stronie firmy lub w profilu zawodowym.",
    "Where will your next portrait appear? A website banner needs space for a headline. A profile photo needs to work at the size of a small circle.\n\nSend us the two places you want to use your photos and we’ll plan the framing around them.",
  ],
};
export function manager(s, rows, now = Date.now()) {
  const b = s.brands.find((x) => x.id === "lkm");
  check(b, "Brak LilKangooMedia");
  const day = clock(now).slice(0, 10);
  const previous = s.jobs.find(
    (j) => j.brand === b.id && j.engine === "portfolio-v1" && j.day === day,
  );
  if (previous) return previous;
  const sources = rows.filter(
    (g) =>
      g.visibility === "public" &&
      g.show_in_portfolio === true &&
      Object.hasOwn(plays, g.slug),
  );
  check(sources.length, "Brak publicznych galerii z dopasowanym tematem");
  const seen = new Set(
    s.jobs.filter((j) => j.brand === b.id).flatMap((j) => j.sources || []),
  );
  sources.sort(
    (a, b) =>
      Number(seen.has(a.slug)) - Number(seen.has(b.slug)) ||
      Object.keys(plays).indexOf(a.slug) - Object.keys(plays).indexOf(b.slug),
  );
  const picks = sources.slice(0, 3);
  const body = [
    "Plan organiczny • LilKangooMedia • " + plus(day, 1) + " – " + plus(day, 7),
    "Cel tygodnia • rozmowy z właścicielami firm na Cyprze. Facebook, język angielski, budżet reklamowy 0 €. Daty są propozycją. Żadna publikacja nie została zaplanowana.",
    ...picks.map((g, i) => {
      const [title, action, copy] = plays[g.slug];
      return (
        plus(day, 1 + i * 3) +
        " • " +
        title +
        "\n" +
        action +
        "\nŹródło do weryfikacji: https://lilkangoomedia.com/portfolio.html#/gallery/" +
        g.slug +
        "\n\nPropozycja posta EN\n" +
        copy
      );
    }),
    "Po tygodniu porównaj liczbę nowych zapytań o każdą usługę. Sprawdź źródło wiadomości przed przypisaniem jej do posta. Nie przypisuj niepotwierdzonych rezerwacji.",
    "Metoda • reguły i gotowe teksty dopasowane do publicznych galerii. Bez analizy zawartości zdjęć i bez wywołania płatnego modelu.",
  ].join("\n\n");
  const j = make(s, b, {
    agent: "manager",
    channel: "Brief",
    brief: "Plan 7 dni z publicznego portfolio • bez kosztu API",
    body,
  });
  Object.assign(j, {
    engine: "portfolio-v1",
    day,
    sources: picks.map((g) => g.slug),
  });
  audit(
    s,
    "Marketing Manager • sprawdzono " +
      rows.length +
      " galerii, wybrano " +
      picks.length +
      " • 0 €",
    b.id,
    j.id,
  );
  return j;
}

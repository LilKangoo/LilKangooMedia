const palette = [
  "#ffaf72",
  "#fb80cf",
  "#ab97ff",
  "#65d8ff",
  "#ff778e",
  "#f6d365",
  "#6befba",
  "#63bdff",
];
const screens = [
  '<path d="M5 10H62M15 5V13M52 5V13M10 19H17M24 19H31M38 19H45M10 27H17M38 27H45M51 27H58M24 35H31M38 35H45"/><rect x="22" y="23" width="10" height="8" fill="currentColor"/>',
  '<rect x="6" y="6" width="26" height="31" rx="3"/><path d="m9 26 7-9 5 5 4-4 5 8M10 32H25M39 10H60M39 16H56M39 22H60M39 28H50"/><circle cx="25" cy="12" r="2"/>',
  '<circle cx="21" cy="18" r="11"/><path d="m29 26 11 11M39 10H60M39 16H54M43 22H60M46 28H59"/><path d="M14 19h14M21 12v13"/>',
  '<path d="M8 32Q28 1 43 29M10 16L21 8M35 9L55 31"/><circle cx="21" cy="8" r="3"/><circle cx="43" cy="29" r="3"/><path d="M48 6H61V17H48Z" fill="currentColor"/>',
  '<path d="M6 6H61V29H6ZM6 35H22M26 35H40M45 35H60"/><path d="M29 12L40 18L29 24Z" fill="currentColor"/>',
  '<path d="M9 15H20L43 5V32L20 23H9ZM15 23L20 35H26L22 24M50 12L57 8M52 19H61M50 26L57 31"/>',
  '<circle cx="31" cy="20" r="7"/><circle cx="10" cy="8" r="4"/><circle cx="53" cy="9" r="5"/><circle cx="51" cy="34" r="4"/><circle cx="12" cy="34" r="4"/><path d="M14 10L25 16M38 17L48 11M37 24L47 32M16 31L26 25"/>',
  '<path d="M6 35H61M10 29V25M19 29V18M28 29V22M37 29V14M46 29V17M55 29V9" stroke-width="4"/><path d="M7 17L20 9L29 13L38 6L46 8L57 3"/>',
];
const metal = (id, a, b) =>
  `<linearGradient id="${id}" x2=".28" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
export function workstation(i) {
  const t = palette[i],
    u = "desk" + i;
  return `<svg class="desk" viewBox="0 0 300 146" aria-hidden="true">
 <defs>${metal(u + "shell", "#fff7db", "#a79990")}${metal(u + "front", "#39405b", "#17192e")}${metal(u + "top", "#616782", "#292e47")}
 <radialGradient id="${u}glow"><stop stop-color="${t}" stop-opacity=".36"/><stop offset="1" stop-color="${t}" stop-opacity="0"/></radialGradient>
 <pattern id="${u}tile" width="27" height="13" patternUnits="userSpaceOnUse" patternTransform="skewX(-19)"><path d="M0 13V0H27" stroke="${t}" stroke-opacity=".16" fill="none"/></pattern>
 </defs>
 <ellipse cx="149" cy="100" rx="148" ry="48" fill="url(#${u}glow)"/>
 <path d="M10 127L45 61H255L290 127V134L282 139H18L10 134Z" fill="#121324" stroke="${t}" stroke-opacity=".36"/>
 <path d="M11 128L45 61H255L289 128Z" fill="#121327" stroke="${t}" stroke-width="2" class="rail"/>
 <path d="M12 127L46 62H254L288 127Z" fill="url(#${u}tile)"/>
 <ellipse cx="145" cy="96" rx="124" ry="42" fill="url(#${u}glow)"/>
 <path d="M19 123L49 66H251L281 123ZM28 133H72M228 133H272" fill="none" stroke="${t}" stroke-opacity=".5"/>
 <g transform="translate(59 9) skewY(-4)">
 <path d="M31 43V68H57V43" fill="#393c57"/><path d="M24 69H64" stroke="${t}" stroke-width="2"/>
 <rect width="91" height="58" rx="5" fill="#262b46" stroke="${t}" stroke-width="1.5"/>
 <rect x="4" y="4" width="83" height="49" rx="3" fill="#080d1a"/>
 <g transform="translate(10 7)" fill="none" color="${t}" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">${screens[i]}</g>
 </g>
 <g transform="translate(191 22) skewY(6)"><rect width="49" height="35" rx="3" stroke="${t}" fill="#101426"/>
 <path d="M7 8H40M7 15H28M7 21H36M7 27H19" stroke="${t}" stroke-width="2" opacity=".7"/>
 <path d="M24 36V53H37" stroke="#525878" stroke-width="4"/></g>
 <ellipse cx="158" cy="113" rx="79" ry="10" fill="#090a15" opacity=".75"/>
 <g transform="translate(156 0)">
 <path d="M-23 79Q-23 66 -10 66H10Q23 66 23 79V102H-23Z" fill="url(#${u}shell)" stroke="#ffefd7"/>
 <path d="M-12 75H12V88H-12Z" fill="#141728"/><circle cx="0" cy="81" r="3" fill="${t}"/>
 <g class="head"><path d="M0 32V16" stroke="#cecbc7" stroke-width="2"/><circle cx="0" cy="15" r="4" fill="${t}" class="rail"/>
 <rect x="-37" y="41" width="74" height="19" rx="5" fill="url(#${u}shell)"/>
 <rect x="-32" y="27" width="64" height="43" rx="13" fill="url(#${u}shell)" stroke="#fff4dd"/>
 <rect x="-27" y="33" width="54" height="31" rx="10" fill="#101427" stroke="#474556" stroke-width="2"/>
 <path d="M-22 41Q-21 36 -15 36H11" stroke="#585b73" stroke-width="1.5" fill="none"/>
 <g fill="${t}" class="rail"><rect x="-14" y="43" width="6" height="10" rx="3"/><rect x="8" y="43" width="6" height="10" rx="3"/></g>
 <path d="M-4 55q4 4 8 0" fill="none" stroke="${t}" stroke-width="1.5"/></g>
 </g>
 <path d="M85 94H225V116L217 120H93L85 116Z" fill="url(#${u}front)" stroke="#555770"/>
 <path d="M96 80H214L228 99H82Z" fill="url(#${u}top)" stroke="#989ab0"/>
 <path d="M88 102H222M115 115H195" stroke="${t}" stroke-width="2" class="rail"/>
 <path d="M134 84H178L182 96H130Z" fill="#141525" stroke="${t}"/><path d="M136 88H176M134 92H178" stroke="${t}" stroke-dasharray="3 2"/>
 <g fill="url(#${u}shell)" stroke="#f4e3c9"><rect x="120" y="76" width="16" height="16" rx="6"/><rect x="177" y="76" width="16" height="16" rx="6"/></g>
 <path d="M101 80H112L111 91H102Z" fill="${t}"/><ellipse cx="106.5" cy="80" rx="5.5" ry="2" fill="#372838" stroke="#fff"/>
 </svg>`;
}
export function brain(active) {
  return `<svg class="brain" viewBox="0 0 300 146" aria-hidden="true">
 <defs><radialGradient id="lkmbrain" cx=".35" cy=".28" r=".7"><stop stop-color="#f9feff"/><stop offset=".24" stop-color="#9afff3"/><stop offset=".7" stop-color="#318ca9"/><stop offset="1" stop-color="#22214d"/></radialGradient></defs>
 <g stroke="#6bfff1"><ellipse cx="150" cy="118" rx="94" ry="20" fill="#111126"/><ellipse cx="150" cy="112" rx="94" ry="20" fill="#152339"/><ellipse cx="150" cy="112" rx="79" ry="14" fill="#09172f" class="rail"/><ellipse cx="150" cy="112" rx="48" ry="8" fill="#66ffee" opacity=".3"/></g>
 <path d="M105 64L130 113H170L195 64Z" fill="#5cfade" opacity=".13"/>
 <circle r="42" cx="150" cy="61" fill="url(#lkmbrain)" stroke="#adfaff" class="rail"/>
 <g fill="none" stroke="#c1fff9" opacity=".7">
 ${[-60, -30, 0, 30, 60].map((a) => `<ellipse cx="150" cy="61" rx="42" ry="14" transform="rotate(${a} 150 61)"/>`).join("")}
 </g>
 <g class="${active ? "orbit" : ""}" stroke="#79e6ff" fill="none"><ellipse cx="150" cy="61" rx="74" ry="23" transform="rotate(-16 150 61)"/><ellipse cx="150" cy="61" rx="67" ry="31" transform="rotate(22 150 61)"/><circle cx="80" cy="82" r="4" fill="white"/><circle cx="205" cy="94" r="3" fill="#e2bbff"/></g></svg>`;
}
export function room(roles, all, labels, esc, paused, brand) {
  const active = all.filter((x) => ["running", "sending"].includes(x.status));
  const seats = Object.entries(roles).map(([key, [name, desc]], i) => {
    const own = all.filter((j) => j.agent === key),
      working = active.find((j) => j.agent === key),
      pending = own.filter((j) => j.status === "review").length;
    const state = working
      ? labels[working.status]
      : pending
        ? pending + " do decyzji"
        : own.length
          ? labels[own[0].status]
          : "Gotowy";
    return `<button type="button" class="agent ${working ? "working" : ""}" data-key="${key}" data-act="agent" style="--t:${palette[i]}" title="${esc(desc)}"><span class="station">0${i + 1}</span>${workstation(i)}<b>${name}</b><span class="signal">${esc(state)}</span></button>`;
  });
  seats.splice(
    4,
    0,
    `<button type="button" class="control" data-act="agent" data-key="content" aria-label="Nowe zadanie">${brain(active.length)}<b>${esc(brand)}</b><span class="signal">${paused ? "STOP" : active.length ? active.length + " w toku" : "Koordynator"} · + Zadanie</span></button>`,
  );
  return (
    '<div class="deck"><svg aria-hidden="true" class="wires" viewBox="0 0 900 600" preserveAspectRatio="none"><path d="M150 105H750M150 295H750M150 495H750M150 110V490M450 110V490M750 110V490"/></svg>' +
    seats.join("") +
    "</div>"
  );
}

"use strict";
// GeoKuledge. Game logic, globe and UI. Needs d3-array, d3-geo, topojson-client, countries.js (COUNTRIES)
// and the question packs bank.js + bank2.js (Q).
{
// ---------- questions ----------
const BANK = Q.map(([id, tags, t, q, a, f, map, topic, mode]) => ({ id, tags: tags.split(" "), t, q, a, f, map: map || null, topic: topic || null, mode: mode || null }));
const byId = new Map(BANK.map(q => [q.id, q]));
const TIER = { 2: { n: "Medium", p: 1 }, 3: { n: "Hard", p: 2 }, 4: { n: "Expert", p: 3 }, 5: { n: "Legend", p: 4 } };
const LEVELS = [2, 3, 4, 5], PER = 2, ROUNDS = LEVELS.length * PER, TO_WIN = 3;
const MI = 1.609344, KEY = "geoduel.v1";   // the storage key keeps its first name, so history survives the rename
// Both players answer from the category picked for the match.
const CATS = [
  { id: "global", name: "Global", sub: "Every region, mixed", tags: null },
  { id: "west", name: "Western Countries", sub: "Europe, USA, Canada, Oceania", tags: ["eu", "us", "west"] },
  { id: "eu", name: "Europe", sub: "Lisbon to Helsinki", tags: ["eu"], region: "eu" },
  { id: "us", name: "USA", sub: "Coast to coast", tags: ["us"], region: "us" },
  { id: "asia", name: "Asia", sub: "Tokyo to Tashkent", tags: ["asia"], region: "asia" },
  { id: "arab", name: "Arab Countries & Gulf", sub: "Morocco to the Gulf", tags: ["arab"], region: "arab" },
  { id: "africa", name: "Africa", sub: "Cairo to the Cape", tags: ["africa"], region: "africa" },
  { id: "latam", name: "Latin America", sub: "Mexico to Patagonia", tags: ["latam"], region: "latam" }];
const CAT = Object.fromEntries(CATS.map(c => [c.id, c]));
// Modes are a second axis over the categories, never part of CATS/CAT (pairsFor caches by category id).
const MODES = [{ id: null, name: "All Questions", sub: "Every topic, mixed" }, { id: "capital", name: "Capitals", sub: "Capital cities only" },
  { id: "nature", name: "Nature", sub: "Peaks, rivers, lakes and coasts" }, { id: "winter", name: "Winter", sub: "Snow, ice and mountains" }];
// A mode asks only its own rows; All (no mode) asks every row, legacy ones included.
const inCat = (q, c, m) => (!c.tags || q.tags.some(t => c.tags.includes(t))) && (!m || q.mode === m);
// Old Europe/USA questions that share a subject; newer packs carry their own topic.
const SAME = [
  ["eu-md-m-germany", "eu-md-blackforest"], ["eu-md-m-norway", "eu-l-galdhopiggen"], ["eu-md-m-greece", "eu-x-peloponnese"],
  ["eu-md-m-portugal", "eu-hd-algarve", "eu-x-azores"], ["eu-md-m-finland", "eu-md-helsinki", "eu-x-aland"], ["eu-hd-m-hungary", "eu-md-budapest"],
  ["eu-hd-m-croatia", "eu-hd-zagreb"], ["eu-hd-m-denmark", "eu-md-copenhagen", "eu-x-bornholm", "eu-l-oresund", "eu-x-faroe"],
  ["eu-hd-m-belgium", "eu-md-brussels", "eu-hd-antwerp"], ["eu-hd-m-serbia", "eu-l-irongates", "eu-hd-transylvania", "eu-l-transfagarasan"],
  ["eu-md-tiber", "eu-hd-arno"], ["eu-md-sicily", "eu-hd-messina", "eu-l-bonifacio", "eu-md-corsica"], ["eu-md-aegean", "eu-x-ionian"],
  ["eu-hd-rhine", "eu-l-rhine"], ["eu-x-m-estonia", "eu-l-peipus"], ["eu-x-m-albania", "eu-l-tirana", "eu-l-ohrid", "eu-l-m-macedonia", "eu-x-skopje"],
  ["eu-l-m-bosnia", "eu-x-sarajevo"], ["eu-l-m-montenegro", "eu-l-podgorica"], ["eu-x-m-lithuania", "eu-l-m-latvia", "eu-l-curonian"],
  ["us-md-austin", "us-x-houston"], ["us-md-tallahassee", "us-x-okeechobee"], ["us-md-sthelens", "us-hd-olympia"],
  ["us-hd-m-oregon", "us-hd-salem", "us-x-columbia", "us-x-hellscanyon", "us-l-boise"], ["us-md-rockies", "us-x-divide", "us-l-elevation"],
  ["us-md-atlanta", "us-hd-m-georgia"], ["us-md-philadelphia", "us-hd-m-pennsylvania"], ["us-md-phoenix", "us-md-m-arizona"],
  ["us-md-batonrouge", "us-md-m-louisiana"], ["us-md-hudson", "us-md-m-newyork"], ["us-hd-kansascity", "us-x-jeffersoncity", "us-x-topeka"],
  ["us-hd-lansing", "us-l-michigancoast"], ["us-hd-glacier", "us-hd-m-montana", "us-l-helena"], ["us-hd-columbus", "us-hd-m-ohio"],
  ["us-hd-outerbanks", "us-x-mitchell", "us-x-m-southcarolina"], ["us-hd-chesapeake", "us-l-annapolis", "us-l-m-maryland", "us-x-dover"],
  ["us-hd-badlands", "us-l-pierre", "us-l-montpelier", "us-l-augusta", "us-hd-acadia", "us-md-m-maine"],
  ["us-hd-saintpaul", "us-md-m-minnesota", "us-l-nwangle"], ["us-x-m-vermont", "us-l-m-newhampshire", "us-x-mtwashington"],
  ["us-hd-zion", "us-md-m-utah", "us-x-saltlake"], ["us-x-m-nebraska", "us-l-lincoln"], ["us-l-m-mississippi", "us-l-jackson", "us-l-miss10"],
  ["us-l-canada", "us-l-cheyenne"]];
const GROUP = new Map();
SAME.forEach((g, i) => g.forEach(id => GROUP.set(id, "g" + i)));
const topic = q => q.topic || GROUP.get(q.id) || q.id;

// ---------- homelands ----------
const HOME = new Map(COUNTRIES.map(([code, name, lon, lat]) => [code, { code, name, ll: [lon, lat] }]));
const home = code => HOME.get(code) || HOME.get("de");
// The iPhone's own flag emoji: two regional letters, or a tag sequence for England, Scotland and Wales.
const emoji = code => code.startsWith("gb-")
  ? "\u{1F3F4}" + [..."gb" + code.slice(3)].map(c => String.fromCodePoint(0xE0000 + c.charCodeAt(0))).join("") + "\u{E007F}"
  : String.fromCodePoint(...[...code.toUpperCase()].map(c => 0x1F1A5 + c.charCodeAt(0)));
const MILES = new Set(["us", "gb", "gb-eng", "gb-sct", "gb-wls", "lr"]);
// The winner says goodbye in the language of their homeland: [match over, between games].
const BYE = { en: ["Bye bye", "Be right back"], de: ["Auf Wiedersehen", "Bis gleich"], fr: ["Au revoir", "À tout de suite"], es: ["Adiós", "Hasta ahorita"],
  it: ["Arrivederci", "A dopo"], pt: ["Tchau", "Até já"], nl: ["Doei", "Tot zo"], ar: ["Ma‘a as-salāma", "Ilā al-liqā’"], tr: ["Hoşça kal", "Görüşürüz"],
  ja: ["Sayōnara", "Mata ne"], zh: ["Zàijiàn", "Huítóu jiàn"], ko: ["Annyeong", "Ittaga bwa"], ru: ["Do svidaniya", "Poka"], pl: ["Do widzenia", "Na razie"],
  sw: ["Kwaheri", "Tutaonana"], hi: ["Alvida", "Phir milenge"], el: ["Antío", "Ta léme"], sv: ["Hej då", "Vi ses"], no: ["Ha det", "Snakkes"], da: ["Farvel", "Vi ses"],
  fi: ["Näkemiin", "Nähdään"], he: ["Shalom", "Lehitra’ot"], fa: ["Khodāhāfez", "Mibinamet"], uk: ["Do pobachennia", "Buvai"], cs: ["Na shledanou", "Zatím"],
  hu: ["Viszontlátásra", "Szia"], ro: ["La revedere", "Pe curând"], id: ["Selamat tinggal", "Sampai jumpa"], vi: ["Tạm biệt", "Hẹn gặp lại"], th: ["Laa gòn", "Jer gan"] };
const LANG = {};
Object.entries({ de: "de at ch li", fr: "fr mc sn ci ml cm ga cg cd ne bf tg bj gn mg ht td cf bi", es: "es mx ar co cl pe ve ec bo py uy cr pa gt hn sv ni cu do gq pr",
  it: "it sm va", pt: "pt br ao mz cv gw st", nl: "nl sr", ar: "ae sa qa bh kw om ye iq sy jo lb ps eg ly tn dz ma mr sd so dj km", tr: "tr", ja: "jp",
  zh: "cn tw hk mo", ko: "kr kp", ru: "ru by kz kg", pl: "pl", sw: "ke tz ug", hi: "in", el: "gr cy", sv: "se", no: "no", da: "dk fo gl", fi: "fi", he: "il",
  fa: "ir af tj", uk: "ua", cs: "cz", hu: "hu", ro: "ro md", id: "id my bn", vi: "vn", th: "th" }).forEach(([l, cs]) => cs.split(" ").forEach(c => { LANG[c] = l; }));
const bye = code => BYE[LANG[code] || "en"];

// ---------- shoot-out cities ----------
// Pair k < 400 is the original grid: Europe city floor(k/20) × US city k%20. Later pairs number every two
// cities of the full list (i < j, j-major), so adding cities at the end never renumbers a pair.
const CITIES = [
  ["Munich", 48.1374, 11.5755, "eu"], ["Berlin", 52.52, 13.405, "eu"], ["Hamburg", 53.5511, 9.9937, "eu"], ["Paris", 48.8566, 2.3522, "eu"], ["London", 51.5074, -0.1278, "eu"],
  ["Rome", 41.9028, 12.4964, "eu"], ["Madrid", 40.4168, -3.7038, "eu"], ["Lisbon", 38.7223, -9.1393, "eu"], ["Vienna", 48.2082, 16.3738, "eu"], ["Prague", 50.0755, 14.4378, "eu"],
  ["Warsaw", 52.2297, 21.0122, "eu"], ["Stockholm", 59.3293, 18.0686, "eu"], ["Oslo", 59.9139, 10.7522, "eu"], ["Copenhagen", 55.6761, 12.5683, "eu"], ["Amsterdam", 52.3676, 4.9041, "eu"],
  ["Dublin", 53.3498, -6.2603, "eu"], ["Athens", 37.9838, 23.7275, "eu"], ["Budapest", 47.4979, 19.0402, "eu"], ["Zurich", 47.3769, 8.5417, "eu"], ["Barcelona", 41.3874, 2.1686, "eu"],
  ["New York City", 40.7128, -74.006, "us"], ["Los Angeles", 34.0522, -118.2437, "us"], ["Chicago", 41.8781, -87.6298, "us"], ["Houston", 29.7604, -95.3698, "us"], ["Miami", 25.7617, -80.1918, "us"],
  ["San Francisco", 37.7749, -122.4194, "us"], ["Seattle", 47.6062, -122.3321, "us"], ["Boston", 42.3601, -71.0589, "us"], ["Washington, D.C.", 38.9072, -77.0369, "us"], ["Denver", 39.7392, -104.9903, "us"],
  ["Atlanta", 33.749, -84.388, "us"], ["Dallas", 32.7767, -96.797, "us"], ["Las Vegas", 36.1699, -115.1398, "us"], ["New Orleans", 29.9511, -90.0715, "us"], ["Phoenix", 33.4484, -112.074, "us"],
  ["Minneapolis", 44.9778, -93.265, "us"], ["Philadelphia", 39.9526, -75.1652, "us"], ["San Diego", 32.7157, -117.1611, "us"], ["Nashville", 36.1627, -86.7816, "us"], ["Detroit", 42.3314, -83.0458, "us"],
  ["Tokyo", 35.6762, 139.6503, "asia"], ["Seoul", 37.5665, 126.978, "asia"], ["Beijing", 39.9042, 116.4074, "asia"], ["Shanghai", 31.2304, 121.4737, "asia"], ["Hong Kong", 22.3193, 114.1694, "asia"],
  ["Bangkok", 13.7563, 100.5018, "asia"], ["Singapore", 1.3521, 103.8198, "asia"], ["Jakarta", -6.2088, 106.8456, "asia"], ["Manila", 14.5995, 120.9842, "asia"], ["Mumbai", 19.076, 72.8777, "asia"],
  ["Delhi", 28.6139, 77.209, "asia"], ["Hanoi", 21.0278, 105.8342, "asia"], ["Kathmandu", 27.7172, 85.324, "asia"], ["Almaty", 43.222, 76.8512, "asia"], ["Tehran", 35.6892, 51.389, "asia"], ["Karachi", 24.8607, 67.0011, "asia"],
  ["Dubai", 25.2048, 55.2708, "arab"], ["Doha", 25.2854, 51.531, "arab"], ["Riyadh", 24.7136, 46.6753, "arab"], ["Jeddah", 21.4858, 39.1925, "arab"], ["Kuwait City", 29.3759, 47.9774, "arab"],
  ["Muscat", 23.588, 58.3829, "arab"], ["Amman", 31.9454, 35.9284, "arab"], ["Beirut", 33.8938, 35.5018, "arab"], ["Baghdad", 33.3152, 44.3661, "arab"],
  ["Cairo", 30.0444, 31.2357, "arab africa"], ["Casablanca", 33.5731, -7.5898, "arab africa"], ["Tunis", 36.8065, 10.1815, "arab africa"], ["Algiers", 36.7538, 3.0588, "arab africa"], ["Khartoum", 15.5007, 32.5599, "arab africa"],
  ["Lagos", 6.5244, 3.3792, "africa"], ["Nairobi", -1.2921, 36.8219, "africa"], ["Addis Ababa", 8.9806, 38.7578, "africa"], ["Johannesburg", -26.2041, 28.0473, "africa"], ["Cape Town", -33.9249, 18.4241, "africa"],
  ["Kinshasa", -4.4419, 15.2663, "africa"], ["Dakar", 14.7167, -17.4677, "africa"], ["Accra", 5.6037, -0.187, "africa"], ["Dar es Salaam", -6.7924, 39.2083, "africa"], ["Luanda", -8.839, 13.2894, "africa"],
  ["Kampala", 0.3476, 32.5825, "africa"], ["Antananarivo", -18.8792, 47.5079, "africa"],
  ["Mexico City", 19.4326, -99.1332, "latam"], ["Bogotá", 4.711, -74.0721, "latam"], ["Lima", -12.0464, -77.0428, "latam"], ["Santiago", -33.4489, -70.6693, "latam"], ["Buenos Aires", -34.6037, -58.3816, "latam"],
  ["São Paulo", -23.5505, -46.6333, "latam"], ["Rio de Janeiro", -22.9068, -43.1729, "latam"], ["Havana", 23.1136, -82.3666, "latam"], ["Panama City", 8.9824, -79.5199, "latam"], ["Caracas", 10.4806, -66.9036, "latam"],
  ["Quito", -0.1807, -78.4678, "latam"], ["Montevideo", -34.9011, -56.1645, "latam"], ["La Paz", -16.4897, -68.1193, "latam"], ["Guatemala City", 14.6349, -90.5069, "latam"],
  ["Toronto", 43.6532, -79.3832, "west"], ["Vancouver", 49.2827, -123.1207, "west"], ["Montreal", 45.5019, -73.5674, "west"], ["Sydney", -33.8688, 151.2093, "west"],
  ["Melbourne", -37.8136, 144.9631, "west"], ["Auckland", -36.8485, 174.7633, "west"], ["Perth", -31.9505, 115.8605, "west"]
].map(([n, lat, lon, tags]) => ({ n, lat, lon, tags: tags.split(" ") }));
const LEGACY = 400, TB_N = LEGACY + CITIES.length * (CITIES.length - 1) / 2;
const greatCircle = (a, b) => {
  const r = Math.PI / 180, la1 = a.lat * r, la2 = b.lat * r, dla = la2 - la1, dlo = (b.lon - a.lon) * r;
  const h = Math.sin(dla / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dlo / 2) ** 2;
  return 2 * 6371.0088 * Math.asin(Math.sqrt(h));
};
function pairOf(k) {
  if (k < LEGACY) return [CITIES[Math.floor(k / 20)], CITIES[20 + k % 20]];
  const t = k - LEGACY;
  let j = Math.floor((1 + Math.sqrt(1 + 8 * t)) / 2);
  while (j * (j - 1) / 2 > t) j--;
  while ((j + 1) * j / 2 <= t) j++;
  return [CITIES[t - j * (j - 1) / 2], CITIES[j]];
}
const PAIRS = {};
// City pairs that fit a category: both cities in it, 400 to 14,000 km apart (both still fit on one side of the globe).
function pairsFor(id) {
  if (PAIRS[id]) return PAIRS[id];
  const c = CAT[id], fits = city => !c.tags || city.tags.some(t => c.tags.includes(t)), list = [];
  for (let k = 0; k < TB_N; k++) {
    const [a, b] = pairOf(k);
    if (k >= LEGACY && ((a.tags[0] === "eu" && b.tags[0] === "us") || (a.tags[0] === "us" && b.tags[0] === "eu"))) continue;
    const d = greatCircle(a, b);
    if (fits(a) && fits(b) && d >= 400 && d <= 14000) list.push(k);
  }
  return (PAIRS[id] = list);
}

// ---------- small helpers ----------
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const fmt = n => Math.round(n).toLocaleString("en-US");
const pl = n => n + " point" + (n === 1 ? "" : "s");
const norm = s => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const icon = n => `<svg aria-hidden="true"><use href="#i-${n}"/></svg>`;
const flagOf = code => `<span class="flag" role="img" aria-label="${esc(home(code).name)}"><i>${emoji(code)}</i></span>`;
const flagHTML = i => flagOf(S.flags[i]);
const barsHTML = t => `<span class="bars" aria-hidden="true">${LEVELS.map(l => `<i${l <= t ? ' class="on"' : ""}></i>`).join("")}</span>`;
const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const haptic = () => { try { $("hap").click(); } catch (e) {} };   // iOS 18+: toggling a switch gives a tick

// ---------- state ----------
let S, tick = null;
const DEF = ["Player 1", "Player 2"];
const fresh = o => ({
  v: 4, phase: "setup",
  names: [(o.names && o.names[0]) || "", (o.names && o.names[1]) || ""],
  flags: [0, 1].map(i => (o.flags && HOME.has(o.flags[i]) ? o.flags[i] : ["us", "de"][i])),
  cat: CAT[o.cat] ? o.cat : "global",
  timer: [0, 20, 30].includes(o.timer) ? o.timer : 0,
  mode: MODES.some(m => m.id === o.mode) ? o.mode : null,
  to: [1, 2, 3, 4].includes(o.to) ? o.to : null,
  seen: Array.isArray(o.seen) ? o.seen.filter(id => byId.has(id)) : [],
  seenTB: Array.isArray(o.seenTB) ? o.seenTB.filter(n => Number.isInteger(n) && n >= 0 && n < TB_N) : [],
  qs: [[], []], ans: [[], []], round: 0, turn: 0, first: 0, gi: 0, cur: null, tb: null, bonus: [0, 0], game: 0, baited: 0, match: null });
const live = () => ["handoff", "question", "answered", "tiebreak"].includes(S.phase) || (S.phase === "results" && !!S.match && !S.match.over);
function save() {
  try { localStorage.setItem(KEY, JSON.stringify({ names: S.names, flags: S.flags, cat: S.cat, timer: S.timer, mode: S.mode, to: S.to, seen: S.seen, seenTB: S.seenTB, live: live() ? S : null })); } catch (e) {}
}
function loadSaved() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
const name = i => (S.names[i] || "").trim() || DEF[i];
const matchCat = () => CAT[(S.match && S.match.cat) || S.cat];
// Winter look: on while Winter is picked on setup, and for the whole of a Winter match.
function winterOn() {
  return (S.phase === "setup" ? S.mode : S.match && S.match.mode) === "winter";
}
// Race clock, Winter only: 4270 ms → "0:04.27", hundredths cut.
const raceTime = ms => { const h = Math.floor(ms / 10), s = Math.floor(h / 100); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}.${String(h % 100).padStart(2, "0")}`; };
// Split to the other racer, as on TV: minus and green when faster, plus and red when slower. Taken from the shown
// (cut) times, so 0:02.59 against 0:01.59 reads +1.00.
const raceGap = (ms, other) => { const a = Math.floor(ms / 10), b = Math.floor(other / 10), d = Math.abs(a - b), cls = a < b ? "ahead" : a > b ? "behind" : "even"; return { txt: `${cls === "ahead" ? "−" : cls === "behind" ? "+" : ""}${Math.floor(d / 100)}.${String(d % 100).padStart(2, "0")}`, cls }; };
// Verdict chips for a right answer: its time, plus the split when the round's first racer also answered right.
const raceChips = (a, p) => {
  if (a.ms == null) return "";
  const o = S.turn === 1 && S.ans[1 - p][S.round], g = o && o.ok && o.ms != null ? raceGap(a.ms, o.ms) : null;
  return `<span class="race">${raceTime(a.ms)}</span>${g ? `<span class="race ${g.cls}">${g.txt}</span>` : ""}`;
};
const who = () => (S.first + S.turn) % 2;
const qpts = i => S.ans[i].reduce((s, a) => s + (a ? a.pts : 0), 0);
const total = i => qpts(i) + S.bonus[i];
// Games needed to win: this match, else the setup choice, else the 3-win default (old saves have no `to`).
const toWin = () => (S.match && S.match.to) || S.to || TO_WIN;
const dotsHTML = i => Array.from({ length: toWin() }, (_, k) => `<i${S.match && k < S.match.wins[i] ? ' class="on"' : ""}></i>`).join("");

// ---------- question history ----------
// A question that has been shown on this phone never comes back, across games, matches and categories.
const unseenIn = (c, t, seen, mode) => BANK.filter(q => q.t === t && inCat(q, c, mode) && !seen.has(q.id) && (!q.map || GEO.ok));
function freshGames(id, mode) {
  const seen = new Set(S.seen), c = CAT[id];
  return Math.min(...LEVELS.map(t => Math.floor(unseenIn(c, t, seen, mode).length / (2 * PER))));
}
const b64u = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), c => c.charCodeAt(0));
// GD2-<one bit per question, in bank order>-<used shoot-out pairs as varints>
function exportCode() {
  const qb = new Uint8Array(Math.ceil(BANK.length / 8)), seen = new Set(S.seen), tb = [];
  BANK.forEach((q, i) => { if (seen.has(q.id)) qb[i >> 3] |= 1 << (i & 7); });
  for (let k of [...new Set(S.seenTB)].sort((a, b) => a - b)) { while (k > 127) { tb.push((k & 127) | 128); k >>>= 7; } tb.push(k); }
  return `GD2-${b64u(qb)}-${tb.length ? b64u(tb) : "0"}`;
}
// Accepts GD2 and the older GD1 (shoot-out pairs as a 400-bit set). Returns how many questions were new, or -1.
function importCode(code) {
  const m = /^GD([12])-([A-Za-z0-9_-]+)-([A-Za-z0-9_-]+)$/.exec(String(code).trim());
  if (!m) return -1;
  let qb, tb;
  try { qb = unb64u(m[2]); tb = m[3] === "0" ? new Uint8Array(0) : unb64u(m[3]); } catch (e) { return -1; }
  const seen = new Set(S.seen), seenTB = new Set(S.seenTB);
  let added = 0;
  BANK.forEach((q, i) => { if ((i >> 3) < qb.length && (qb[i >> 3] >> (i & 7)) & 1 && !seen.has(q.id)) { seen.add(q.id); added++; } });
  if (m[1] === "1") { for (let k = 0; k < LEGACY && (k >> 3) < tb.length; k++) if ((tb[k >> 3] >> (k & 7)) & 1) seenTB.add(k); }
  else { let k = 0, sh = 0; for (const b of tb) { k |= (b & 127) << sh; if (b & 128) sh += 7; else { if (k < TB_N) seenTB.add(k); k = 0; sh = 0; } } }
  S.seen = [...seen]; S.seenTB = [...seenTB];
  return added;
}

// ---------- drawing questions ----------
// Per level, four fresh questions from the category: two each. Topics stay apart within a game. Picks come in
// twins of the same region and kind (map or text), one per player, so both get the same regional mix (dealt
// singly, Global often handed one player most of the USA). A pool without twins falls back to singles, with
// the map questions dealt so both players get the same number, give or take one.
function draw(id, mode) {
  const c = CAT[id], seen = new Set(S.seen), used = new Set(), qs = [[], []];
  const free = q => !used.has(topic(q)), twin = q => [...q.tags].sort().join() + (q.map ? " map" : "");
  for (const t of LEVELS) {
    const pool = shuffle(unseenIn(c, t, seen, mode)), picks = [];
    if (pool.length < 2 * PER) return null;
    for (const q of pool) {
      const m = picks.length < 2 * PER && free(q) && pool.find(r => r !== q && free(r) && topic(r) !== topic(q) && twin(r) === twin(q));
      if (m) { picks.push(q, m); used.add(topic(q)); used.add(topic(m)); }
    }
    for (const q of pool) if (picks.length < 2 * PER && free(q)) { picks.push(q); used.add(topic(q)); }
    for (const q of pool) if (picks.length < 2 * PER && !picks.includes(q)) picks.push(q);
    picks.sort((a, b) => (b.map ? 1 : 0) - (a.map ? 1 : 0));   // stable: twins stay adjacent, so the deal splits them
    const s = Math.random() < .5 ? 0 : 1, mine = [[], []];
    picks.forEach((q, i) => mine[(i + s) % 2].push(q));
    for (const p of [0, 1]) qs[p].push(...shuffle(mine[p]).map(q => q.id));
  }
  return qs;
}

// ---------- match and game flow ----------
function startMatch() {
  const to = toWin();   // a best of N plays at most N games: never start one the pool cannot finish
  if (freshGames(S.cat, S.mode) < 2 * to - 1) return render();
  S.match = { wins: [0, 0], log: [], over: false, f0: Math.random() < .5 ? 0 : 1, cat: S.cat, mode: S.mode, to };
  startGame();
}
function startGame() {
  const qs = draw(S.match.cat, S.match.mode);
  if (!qs) return render();
  S.qs = qs;
  S.seen = [...new Set(S.seen.concat(qs[0], qs[1]))];
  S.gi = S.match.log.length;
  S.first = (S.match.f0 + S.gi) % 2;
  S.ans = [[], []]; S.bonus = [0, 0]; S.round = 0; S.turn = 0; S.tb = null; S.game++;
  beginTurn();
}
function beginTurn() {
  const p = who(), q = byId.get(S.qs[p][S.round]);
  S.cur = { p, id: q.id, opts: shuffle(q.a), pick: null, locked: false, end: 0, t0: S.timer ? 0 : Date.now() };   // t0: answering starts
  S.phase = S.timer ? "handoff" : "question";
  render();
  camera();
}
async function startClock() {
  S.phase = "question"; S.cur.end = 0;
  render();
  await camera(650);
  if (S.phase === "question" && S.cur && !S.cur.locked) { S.cur.t0 = Date.now(); S.cur.end = S.cur.t0 + S.timer * 1000; runClock(); save(); }
}
function choose(i) {
  if (!S.cur || S.cur.locked || S.phase !== "question") return;
  if (S.cur.pick !== i) haptic();
  S.cur.pick = i; render();
}
function lock(timeUp) {
  if (!S.cur || S.cur.locked) return;
  const q = byId.get(S.cur.id), p = S.cur.p, i = S.cur.pick;
  const txt = i == null ? null : S.cur.opts[i], ok = txt === q.a[0];
  S.ans[p][S.round] = { pick: txt, ok, pts: ok ? TIER[q.t].p : 0, late: !!timeUp && i == null, ms: ok && S.cur.t0 ? Date.now() - S.cur.t0 : null };
  S.cur.locked = true; S.phase = "answered";
  haptic();
  render();
  if (ok) { const el = $("pts" + p); if (el) { el.classList.remove("bump"); void el.offsetWidth; el.classList.add("bump"); flyPts(el, S.ans[p][S.round].pts); } }
  if (ok && streak(p) >= 3) setTimeout(haptic, 120);   // hot streak: a second tick
  $("next").focus({ preventScroll: true });
}
function next() {
  if (S.turn === 0) { S.turn = 1; return beginTurn(); }
  S.round++; S.turn = 0;
  if (S.round < ROUNDS) return beginTurn();
  S.cur = null;
  if (total(0) === total(1)) startTB(""); else endGame();
}
function endGame() {
  const M = S.match, t = [total(0), total(1)], w = t[0] > t[1] ? 0 : 1;
  if (M.log.length === S.gi) {
    M.log.push({ s: t, w, so: S.bonus[w] > 0 });
    M.wins[w]++;
    M.over = M.wins[w] >= toWin();
  }
  S.cur = null; S.phase = "results";
  render();
  window.scrollTo(0, 0);
}
function startTB(note) {
  const here = S.tb ? S.tb.used : [], taken = new Set(S.seenTB.concat(here)), all = pairsFor(S.match.cat);
  const free = all.filter(k => !taken.has(k)), left = all.filter(k => !here.includes(k));
  const from = free.length ? free : left.length ? left : pairsFor("global").filter(k => !here.includes(k));
  const k = from[Math.floor(Math.random() * from.length)];
  S.seenTB.push(k);
  S.tb = { k, used: here.concat(k), order: [S.first, 1 - S.first], step: 0, g: [null, null], unit: S.tb ? S.tb.unit : S.flags.map(f => (MILES.has(f) ? "mi" : "km")), win: null, err: null, note };
  S.phase = "tiebreak"; render(); window.scrollTo(0, 0);
}
function lockGuess() {
  const tb = S.tb, i = tb.order[tb.step], inp = $("tbin");
  const raw = parseInt((inp ? inp.value : "").replace(/\D/g, ""), 10);
  if (!(raw > 0)) { if (inp) { inp.focus(); inp.setAttribute("aria-invalid", "true"); } return; }
  tb.g[i] = { raw, unit: tb.unit[i], km: tb.unit[i] === "mi" ? raw * MI : raw };
  tb.step++; haptic(); render();
}
function reveal() {
  const tb = S.tb, [a, b] = pairOf(tb.k), truth = greatCircle(a, b), e = [0, 1].map(i => Math.abs(tb.g[i].km - truth));
  if (Math.round(e[0]) === Math.round(e[1])) return startTB("Exactly as close as each other, so here comes another one.");
  tb.err = e; tb.win = e[0] < e[1] ? 0 : 1; S.bonus[tb.win] = 1; haptic();
  if (G.tb) G.tb.drawArc(1100);
  render();
}
function toSetup() { S.phase = "setup"; S.cur = null; S.tb = null; S.match = null; render(); window.scrollTo(0, 0); }

// ---------- globe ----------
const GEO = { ok: false, done: false };
const SPHERE = { type: "Sphere" };
// Rough outlines of the regions: they frame a turn and tint the category icons.
const RINGS = {
  eu: [[-10, 36], [-9.8, 43.5], [-10.5, 52], [-7, 58.5], [5, 62], [16, 69.5], [26, 71], [31, 70], [31, 60], [40, 50], [40, 45], [28, 41], [26, 35], [15, 36.5], [-5.5, 36]],
  us: [[-124.7, 48.4], [-124.4, 40.4], [-117.1, 32.5], [-111, 31.3], [-106.5, 31.8], [-97.4, 25.9], [-81.8, 24.5], [-80, 32], [-75.5, 35.2], [-70, 41.7], [-67, 44.8], [-69.2, 47.4], [-83, 46], [-95.2, 49], [-123, 49]],
  canada: [[-141, 60], [-141, 69.6], [-120, 70], [-95, 72], [-80, 74], [-62, 66], [-55, 52], [-52.6, 47.5], [-60, 46], [-67, 44.8], [-69.2, 47.4], [-83, 46], [-95.2, 49], [-123, 49], [-130, 54.5], [-137, 59]],
  australia: [[113, -22], [114, -35], [125, -33], [135, -35], [141, -38.5], [146, -43.6], [150, -37.5], [153.6, -28], [153, -25], [146, -19], [142, -10.7], [136, -12], [130, -12], [122, -17]],
  nz: [[166, -46.5], [168.5, -47.3], [174, -41.5], [178.5, -37.6], [173, -34.4], [172.6, -40.5]],
  asia: [[40, 43.5], [47, 44], [52, 42], [55, 45], [60, 47], [69, 55], [87, 49.5], [97, 52], [105, 50], [120, 53], [127, 49.5], [131, 43], [141.5, 45.5], [146, 44], [141.5, 35], [131, 31], [122, 25], [120.5, 18.5], [126.5, 7], [125.5, -9], [116, -9], [106, -7], [95, 5.5], [98, 8], [92, 21], [88, 21.5], [81, 6], [77, 8], [73, 16], [67, 24.8], [61.5, 25], [61, 31.5], [56, 37.5], [48, 38.5], [44, 38], [40, 40]],
  arab: [[-17, 21], [-13, 28], [-6, 35.8], [10, 37.3], [20, 32.5], [25, 32], [35, 33.5], [36, 36.5], [42, 37.2], [46, 34], [48.5, 29.5], [51, 26.3], [56.3, 26.5], [59.8, 22.5], [52, 16], [43.3, 12.6], [51.3, 11.9], [49, 2], [41, -1.5], [34, 10], [24, 10], [16, 20], [0, 19], [-5, 16], [-12, 15]],
  africa: [[-17.5, 14.7], [-13, 8], [-7.5, 4.3], [2, 6], [9.5, 4], [9, -1], [12, -6], [13.5, -12.5], [11.8, -17], [15, -27], [18.4, -34.8], [25, -34], [32.8, -26.5], [35.5, -24], [40.5, -15], [40, -10.5], [39.3, -4.7], [41.5, -1.5], [51.3, 11.9], [43.3, 12.6], [39, 16], [37, 21], [35, 23.5], [32.5, 29.9], [34, 31.3], [25, 32], [20, 32.5], [10, 37.3], [-6, 35.8], [-13, 28], [-17, 21]],
  madagascar: [[49.3, -12], [50.5, -15.5], [47.2, -25], [43.5, -23.5], [44, -17], [46.5, -15.5]],
  latam: [[-117, 32.5], [-106.5, 31.8], [-97.2, 25.9], [-87, 21.5], [-74, 20.5], [-68, 18.5], [-61, 15], [-59.4, 13.1], [-60.8, 10.5], [-51, 4], [-50, 0], [-35, -5], [-39, -15], [-41, -22], [-48, -25.5], [-53.4, -33.7], [-58, -38.5], [-65, -55], [-73, -53], [-75.5, -46], [-73.5, -37], [-71.5, -30], [-70.3, -18], [-76, -14], [-81.3, -5], [-80, 1], [-79.5, 8], [-83.6, 9], [-87.5, 13], [-92, 14.5], [-105.5, 19.5], [-110, 22.9], [-115, 30]] };
const TINT = { west: ["eu", "us", "canada", "australia", "nz"], eu: ["eu"], us: ["us"], asia: ["asia"], arab: ["arab"], africa: ["africa", "madagascar"], latam: ["latam"] };
const ICONVIEW = { global: { lon: -30, lat: 25 }, west: { lon: -40, lat: 42 }, eu: { lon: 14, lat: 50 }, us: { lon: -97, lat: 38 }, asia: { lon: 95, lat: 30 }, arab: { lon: 25, lat: 25 }, africa: { lon: 20, lat: 2 }, latam: { lon: -68, lat: -12 } };
// d3 reads a ring clockwise as its inside; a ring wound the other way would cover the rest of the world.
const polygon = ring => { let p = { type: "Polygon", coordinates: [[...ring, ring[0]]] }; if (d3.geoArea(p) > 2 * Math.PI) p = { type: "Polygon", coordinates: [[...ring, ring[0]].reverse()] }; return p; };
const POLY = {};
const ATLANTIC = { lon: -42, lat: 41, k: 1.02 };
async function loadGeo() {
  try {
    const [w, u] = await Promise.all(["data/world.json", "data/states.json"].map(f => fetch(f).then(r => { if (!r.ok) throw new Error(f); return r.json(); })));
    GEO.land = topojson.merge(w, w.objects.countries.geometries);
    GEO.borders = topojson.mesh(w, w.objects.countries, (a, b) => a !== b);
    GEO.smesh = topojson.mesh(u, u.objects.states, (a, b) => a !== b);
    GEO.grat = d3.geoGraticule10();
    GEO.by = new Map();
    for (const f of topojson.feature(w, w.objects.countries).features) GEO.by.set("w:" + f.properties.name, f);
    for (const f of topojson.feature(u, u.objects.states).features) GEO.by.set("us:" + f.properties.name, f);
    for (const [k, ring] of Object.entries(RINGS)) POLY[k] = polygon(ring);
    GEO.ok = true;
  } catch (e) { GEO.ok = false; }
  GEO.done = true;
}
// US questions point at a state, everything else at a country.
const feature = q => GEO.by && GEO.by.get((q.tags.length === 1 && q.tags[0] === "us" ? "us:" : "w:") + q.map);
let PAL = null;
function palette() {
  if (PAL) return PAL;
  const p = $("probe"), c = v => { p.style.color = `var(${v})`; return getComputedStyle(p).color; };
  const clear = s => { const m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(s); return m ? `rgba(${m[1]},${m[2]},${m[3]},0)` : "rgba(0,0,0,0)"; };
  const dark = matchMedia("(prefers-color-scheme: dark)").matches, glow = c("--glow"), shade = dark ? "rgba(0,0,0,.42)" : "rgba(30,60,100,.16)";
  return (PAL = { dark, sea: c("--sea"), sea2: c("--sea2"), land: c("--land"), border: c("--border"), grat: c("--grat"), glow, glow0: clear(glow), shade, shade0: clear(shade),
    hit: c("--orange"), tint: c("--tint"), label: c("--label"), arc: dark ? "#fff" : "rgba(0,0,0,.42)", halo: dark ? "rgba(0,0,0,.75)" : "rgba(255,255,255,.92)" });
}
// For a place made of several pieces, frame the biggest one (mainland, not the islands).
function anchorOf(t) {
  const geo = t.geometry || t;
  if (geo.type !== "MultiPolygon") return geo;
  let best = null, area = -1;
  for (const coordinates of geo.coordinates) { const p = { type: "Polygon", coordinates }, a = d3.geoArea(p); if (a > area && a < 6) { area = a; best = p; } }
  return best || geo;
}
const EMOJI_FONT = '"Apple Color Emoji","Noto Color Emoji","Segoe UI Emoji",sans-serif';
// A map pin: white disc, the player's flag inside.
function drawPin(ctx, x, y, code, r) {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,.3)"; ctx.shadowBlur = 8; ctx.shadowOffsetY = 2;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.fillStyle = "#fff"; ctx.fill();
  ctx.restore();
  ctx.font = `${Math.round(r * 1.12)}px ${EMOJI_FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = "#000";   // Safari paints a colour emoji through the current fill: the globe's shading gradient hid the flag
  ctx.fillText(/^[\w-]+$/.test(code) ? emoji(code) : code, x, y + r * .07);   // a country code, or an emoji as is
}
function makeGlobe(canvas, mini = false) {
  const ctx = canvas.getContext("2d");
  const proj = d3.geoOrthographic().clipAngle(90);
  const path = d3.geoPath(proj, ctx);
  const g = { view: { ...ATLANTIC }, frame: null, frameTo: null, hit: null, pins: [], arc: null, cities: null, arcT: 0, arcAnim: false, tint: null, target: null, W: 0, H: 0, dpr: 1, anim: 0, lite: false, finish: null };
  // Layout size, not the on-screen box: the receipt cards are rotated.
  g.size = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(3, window.devicePixelRatio || 1);
    if (!w || !h) return 0;
    if (w === g.W && h === g.H && dpr === g.dpr) return 1;
    g.W = w; g.H = h; g.dpr = dpr;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    return 2;
  };
  g.fr = () => g.frame || { x: 0, y: 0, w: g.W, h: g.H };
  g.apply = (v, f = g.fr()) => proj.rotate([-v.lon, -v.lat]).scale(Math.min(f.w, f.h) * (mini ? .5 : .45) * v.k).translate([f.x + f.w / 2, f.y + f.h / 2]);
  g.visible = ll => d3.geoDistance(ll, [g.view.lon, g.view.lat]) < Math.PI / 2 - .02;
  // Map label with a halo, centred under its point and kept inside the canvas.
  const label = (text, x, y) => {
    const C = palette();
    ctx.font = "600 13px system-ui,-apple-system,sans-serif"; ctx.textBaseline = "middle"; ctx.textAlign = "center"; ctx.lineJoin = "round";
    const w = ctx.measureText(text).width / 2 + 4;
    x = Math.max(w, Math.min(g.W - w, x));
    ctx.lineWidth = 4; ctx.strokeStyle = C.halo; ctx.strokeText(text, x, y); ctx.fillStyle = C.label; ctx.fillText(text, x, y);
  };
  g.draw = () => {
    if (!GEO.ok || !g.W) return;
    const C = palette();
    g.apply(g.view);
    proj.precision(g.lite || mini ? 1.5 : .5);
    ctx.setTransform(g.dpr, 0, 0, g.dpr, 0, 0);
    ctx.clearRect(0, 0, g.W, g.H);
    const [cx, cy] = proj.translate(), r = proj.scale(), whole = r < Math.max(g.W, g.H) * 1.5;
    if (whole && !mini) {
      const glow = ctx.createRadialGradient(cx, cy, r * .96, cx, cy, r * 1.1);
      glow.addColorStop(0, C.glow); glow.addColorStop(1, C.glow0);
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, r * 1.1, 0, 2 * Math.PI); ctx.fill();
    }
    const sea = ctx.createRadialGradient(cx - r * .35, cy - r * .4, r * .05, cx, cy, r);
    sea.addColorStop(0, C.sea2); sea.addColorStop(1, C.sea);
    ctx.beginPath(); path(SPHERE); ctx.fillStyle = sea; ctx.fill();
    if (!mini) { ctx.beginPath(); path(GEO.grat); ctx.strokeStyle = C.grat; ctx.lineWidth = .5; ctx.stroke(); }
    ctx.beginPath(); path(GEO.land); ctx.fillStyle = C.land; ctx.fill();
    if (g.tint) {
      ctx.save();
      if (g.tint !== "all") { ctx.beginPath(); for (const k of g.tint) path(POLY[k]); ctx.clip(); }
      ctx.beginPath(); path(GEO.land); ctx.fillStyle = C.tint; ctx.fill();
      ctx.restore();
    }
    if (!mini) {
      ctx.beginPath(); path(GEO.borders); path(GEO.smesh);
      ctx.strokeStyle = C.border; ctx.lineWidth = .6; ctx.lineJoin = "round"; ctx.stroke();
    }
    if (g.hit) { ctx.beginPath(); path(g.hit); ctx.fillStyle = C.hit; ctx.fill(); ctx.strokeStyle = "rgba(0,0,0,.22)"; ctx.lineWidth = .8; ctx.stroke(); }
    if (whole) {
      const shade = ctx.createRadialGradient(cx - r * .3, cy - r * .35, r * .3, cx, cy, r * 1.01);
      shade.addColorStop(0, C.shade0); shade.addColorStop(1, C.shade);
      ctx.beginPath(); path(SPHERE); ctx.fillStyle = shade; ctx.fill();
    }
    if (g.arc) {
      ctx.save();
      ctx.beginPath(); path({ type: "LineString", coordinates: g.arc });
      ctx.setLineDash([.1, 7]); ctx.lineCap = "round"; ctx.lineWidth = 3.2; ctx.strokeStyle = C.arc;
      if (C.dark) { ctx.shadowColor = "rgba(0,0,0,.35)"; ctx.shadowBlur = 3; }
      ctx.stroke();
      ctx.restore();
    }
    if (g.cities) {
      if (g.arcT > 0) {
        const ip = d3.geoInterpolate(g.cities[0].ll, g.cities[1].ll), pts = [];
        for (let i = 0; i <= 64; i++) pts.push(ip(i / 64 * g.arcT));
        ctx.beginPath(); path({ type: "LineString", coordinates: pts });
        ctx.strokeStyle = C.hit; ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.stroke();
      }
      for (const c of g.cities) {
        if (!g.visible(c.ll)) continue;
        const [x, y] = proj(c.ll);
        ctx.beginPath(); ctx.arc(x, y, 5, 0, 2 * Math.PI); ctx.fillStyle = C.hit; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = "#fff"; ctx.stroke();
        label(c.n, x, y + 17);
      }
    }
    for (const p of g.pins) {
      if (!g.visible(p.ll)) continue;
      const [x, y] = proj(p.ll), pr = Math.max(13, Math.min(17, r * .075));
      drawPin(ctx, x, y, p.flag, pr);
      if (p.label) label(p.label(), x, y + pr + 13);
    }
  };
  // The view that makes a place, a region outline or a route fill `frac` of the frame.
  g.viewFor = (t, f = g.fr(), frac = .28, maxK = 14, center = null) => {
    const a = t.type === "Feature" ? anchorOf(t) : t;
    const [lon, lat] = center || d3.geoCentroid(a);
    g.apply({ lon, lat, k: 1 }, f);
    const b = d3.geoPath(proj).bounds(a), mx = f.x + f.w / 2, my = f.y + f.h / 2;
    const size = Math.max(2 * Math.max(mx - b[0][0], b[1][0] - mx) / f.w, 2 * Math.max(my - b[0][1], b[1][1] - my) / f.h);
    return { lon, lat, k: Math.max(.9, Math.min(maxK, frac / Math.max(size, 1e-4))) };
  };
  g.viewOf = (t, f) => {
    if (typeof t === "string") return g.viewFor({ type: "MultiPoint", coordinates: RINGS[t] }, f, .9, 6);
    if (t.home != null) { const ll = home(S.flags[t.home]).ll; return { lon: ll[0], lat: Math.max(-50, Math.min(55, ll[1])), k: 1.06 }; }
    return g.viewFor(t, f);
  };
  // The one orchestrated motion: a flight across the globe when the phone changes hands.
  // A tap lands it at once; a newer flight takes over from wherever this one is.
  let pending = null;
  const settle = () => { cancelAnimationFrame(g.anim); g.anim = 0; g.finish = null; g.lite = false; const p = pending; pending = null; if (p) p(); };
  g.jump = (to, f) => { settle(); g.frame = g.frameTo = f || g.frameTo || g.frame; g.view = { ...to }; g.draw(); };
  g.fly = (to, f1, ms) => new Promise(done => {
    settle();
    const f0 = { ...g.fr() }, from = { ...g.view };
    f1 = f1 || f0; g.frameTo = f1;
    const dist = d3.geoDistance([from.lon, from.lat], [to.lon, to.lat]);
    const still = dist < 1e-4 && Math.abs(Math.log(to.k / from.k)) < 1e-3 && ["x", "y", "w", "h"].every(p => Math.abs(f1[p] - f0[p]) < .5);
    if (still || ms === 0 || reduceMotion() || !g.W || !GEO.ok) { g.frame = f1; g.view = { ...to }; g.draw(); return done(); }
    const hop = dist > .6;
    ms = ms || (hop ? 1000 : 450);
    const ip = d3.geoInterpolate([from.lon, from.lat], [to.lon, to.lat]);
    const lk0 = Math.log(from.k), lk1 = Math.log(to.k), lkc = Math.log(Math.min(from.k, to.k, 1.1));
    const ease = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2, mix = (a, b, e) => a + (b - a) * e;
    const t0 = performance.now();
    pending = done; g.lite = true;
    g.finish = () => { settle(); g.frame = f1; g.view = { ...to }; g.draw(); };
    const step = now => {
      const t = Math.min(1, (now - t0) / ms), e = ease(t), [lon, lat] = ip(e);
      const lk = hop ? (e < .5 ? mix(lk0, lkc, ease(e * 2)) : mix(lkc, lk1, ease(e * 2 - 1))) : mix(lk0, lk1, e);
      g.frame = { x: mix(f0.x, f1.x, e), y: mix(f0.y, f1.y, e), w: mix(f0.w, f1.w, e), h: mix(f0.h, f1.h, e) };
      g.view = { lon, lat, k: Math.exp(lk) };
      if (t < 1) { g.draw(); g.anim = requestAnimationFrame(step); } else g.finish();
    };
    g.anim = requestAnimationFrame(step);
  });
  g.drawArc = ms => {
    g.arcT = 0;
    if (reduceMotion()) { g.arcT = 1; return g.draw(); }
    const t0 = performance.now();
    g.arcAnim = true;
    const step = now => { g.arcT = Math.min(1, (now - t0) / ms); g.draw(); if (g.arcT < 1) requestAnimationFrame(step); else g.arcAnim = false; };
    requestAnimationFrame(step);
  };
  return g;
}
const G = { hero: null, game: null, tb: null, icons: [] };
const pinOf = p => ({ ll: home(S.flags[p]).ll, flag: S.flags[p], label: () => name(p) });
// The globe's stage on the game screen: the space between the score capsule and the answer sheet.
function gameFrame() {
  const top = $("cap").getBoundingClientRect().bottom + 6, bottom = $("sheet").getBoundingClientRect().top - 6;
  return { x: 0, y: top, w: G.game.W, h: Math.max(120, bottom - top) };
}
// Point the game globe: the player's homeland when the phone changes hands, then the question:
// the mystery place in orange, or the category's region (homeland again for the mixed categories).
function camera(ms) {
  const g = G.game;
  if (!g || !GEO.ok || !S.cur || $("v-game").hidden || !g.size()) return Promise.resolve();
  const q = byId.get(S.cur.id), p = S.cur.p, region = matchCat().region;
  const f = q.map && S.phase !== "handoff" ? feature(q) : null;
  g.hit = f || null;
  g.pins = f ? [] : [pinOf(p)];
  g.target = f || (S.phase !== "handoff" && region ? region : { home: p });
  const fr = gameFrame();
  return g.fly(g.viewOf(g.target, fr), fr, ms);
}
// Keep the target framed when the sheet grows (answer revealed) or the screen rotates.
function refit() {
  const g = G.game;
  if (!g || !GEO.ok || !g.target || $("v-game").hidden) return;
  const sz = g.size();
  if (!sz) return;
  const fr = gameFrame(), was = g.frameTo || g.fr();
  if (sz === 2) return g.jump(g.viewOf(g.target, fr), fr);
  if (["x", "y", "w", "h"].some(p => Math.abs(fr[p] - was[p]) > 1)) g.fly(g.viewOf(g.target, fr), fr, 380);
}

// ---------- rendering ----------
const SCREENS = { setup: "v-setup", handoff: "v-game", question: "v-game", answered: "v-game", tiebreak: "v-tb", results: "v-res" };
function render() {
  for (const v of ["v-setup", "v-game", "v-tb", "v-res"]) $(v).hidden = v !== SCREENS[S.phase];
  document.documentElement.style.overflow = SCREENS[S.phase] === "v-game" ? "hidden" : "";
  document.documentElement.dataset.screen = SCREENS[S.phase];   // lets the status bar area match the screen
  const w = winterOn();
  if (document.documentElement.classList.contains("winter") !== w) {   // the globes cache their colours: repaint them
    document.documentElement.classList.toggle("winter", w);
    if (w) paintSnow();
    PAL = null;
    for (const g of [G.hero, G.game, G.tb]) if (g) g.draw();
  }
  if (S.phase === "setup") renderSetup();
  else if (S.phase === "tiebreak") renderTB();
  else if (S.phase === "results") renderRes();
  else renderGame();
  save();
}
// Winter snow: one set of flakes for both layers (lists and game), made the first time Winter turns on.
// Negative delays start every flake mid-fall; --y is where it rests when Reduce Motion stops the fall.
function paintSnow() {
  if ($("snow").firstChild) return;
  const r = (a, b, d = 1) => (a + Math.random() * (b - a)).toFixed(d);
  $("snow").innerHTML = $("snow-g").innerHTML = Array.from({ length: 40 }, () =>
    `<i style="--x:${r(0, 100)}vw;--y:${r(2, 96)}vh;--s:${r(3, 7.5)}px;--t:${r(7, 14)}s;--d:-${r(0, 14)}s;--o:${r(.5, .95, 2)};--dx:${r(-40, 40, 0)}px"></i>`).join("");
  const bulbs = ["#fff1b8", "#ff4d4d", "#f4c430", "#34c759", "#5ab0ff"];   // warm white, red, gold, green, blue
  $("lights").innerHTML = Array.from({ length: 40 }, (_, i) => `<i style="--i:${i};--c:${bulbs[i % 5]};--d:-${r(0, 2.6)}s"></i>`).join("");
}
function renderSetup() {
  clearInterval(tick);
  for (const i of [0, 1]) {
    const el = $("name" + i);
    if (document.activeElement !== el) el.value = S.names[i];
    $("flag" + i).innerHTML = flagHTML(i);
    $("flag" + i).setAttribute("aria-label", `${DEF[i]} homeland: ${home(S.flags[i]).name}. Change`);
    $("cty" + i).innerHTML = `<span>${esc(home(S.flags[i]).name)}</span>${icon("chev")}`;
  }
  for (const b of $("timer").querySelectorAll("button")) b.setAttribute("aria-checked", String(+b.dataset.t === S.timer));
  if (!$("levels").firstChild) $("levels").innerHTML = LEVELS.map(t => `<div class="row ico"><span class="ib">${barsHTML(t)}</span><span class="rl">${TIER[t].n}</span><span class="trail">${pl(TIER[t].p)}</span></div>`).join("");
  if (!$("cats").firstChild) $("cats").innerHTML = CATS.map(c => `<button class="row cat" type="button" role="radio" data-cat="${c.id}"><canvas class="mini" aria-hidden="true"></canvas><span class="rl">${esc(c.name)}<span class="sub">${esc(c.sub)}</span></span><span class="trail num"></span>${icon("check").replace("<svg", '<svg class="tick"')}</button>`).join("");
  // Only modes with questions of their own are offered; with just All left, the section hides.
  const modes = MODES.filter(m => !m.id || BANK.some(q => q.mode === m.id));
  if (!modes.some(m => m.id === S.mode)) S.mode = null;
  $("modes-h").hidden = $("modes").hidden = modes.length < 2;
  const mName = S.mode && MODES.find(m => m.id === S.mode).name, none = id => S.mode && !BANK.some(q => inCat(q, CAT[id], S.mode));
  for (const row of $("cats").children) {
    const id = row.dataset.cat, n = GEO.done ? freshGames(id, S.mode) : null;
    row.setAttribute("aria-checked", String(id === S.cat));
    row.classList.toggle("dry", n === 0);
    row.querySelector(".trail").textContent = n == null ? "" : n === 0 ? (none(id) ? `No ${mName}` : "Played") : `${n} game${n === 1 ? "" : "s"}`;
  }
  const n = GEO.done ? freshGames(S.cat, S.mode) : 0, bo = 2 * toWin() - 1, c = CAT[S.cat], geoErr = GEO.done && !GEO.ok;
  $("hero-card").hidden = geoErr;
  $("geo-err").hidden = !geoErr;
  $("fresh").textContent = !GEO.done ? "Loading the globe…"
    : geoErr ? "Globe’s taking a quick breather. Check your signal."
    : none(S.cat) ? `${c.name} has no ${mName} questions yet. Pick another category or All Questions.`
    : n >= bo ? `Both of you answer ${c.name}${S.mode ? " " + mName : ""} questions. A best of ${bo} needs up to ${bo} fresh game${bo === 1 ? "" : "s"}.`
    : n > 0 ? `${c.name} has fresh questions for ${n} game${n === 1 ? "" : "s"}, less than a full best of ${bo}. Ask Claude for a new pack, or pick another category.`
    : `Every ${c.name} question has been played on this iPhone. Pick another category or ask Claude for a new pack.`;
  $("go").disabled = !GEO.done || n < bo;
  for (const b of $("len").querySelectorAll("button")) { b.setAttribute("aria-checked", String(+b.dataset.to === toWin())); b.disabled = GEO.done && n < 2 * b.dataset.to - 1; }
  $("modes").innerHTML = modes.map(m => { const k = GEO.done ? freshGames(S.cat, m.id) : null;
    return `<button class="row cat${k === 0 ? " dry" : ""}" type="button" role="radio" data-m="${m.id || ""}" aria-checked="${S.mode === m.id}"${k === 0 ? " disabled" : ""}><span class="rl">${m.name}<span class="sub">${m.sub}</span></span><span class="trail num">${k === null ? "" : k === 0 ? `None in ${esc(c.name)}` : `${k} game${k === 1 ? "" : "s"}`}</span>${icon("check").replace("<svg", '<svg class="tick"')}</button>`; }).join("");
  document.body.dataset.ready = GEO.done ? "1" : "";
  drawHero(); drawIcons();
}
function drawHero() {
  if (!GEO.ok || $("v-setup").hidden) return;
  if (!G.hero) G.hero = makeGlobe($("hero-globe"));
  const g = G.hero, a = home(S.flags[0]).ll, b = home(S.flags[1]).ll;
  if (!g.size()) return;
  if (d3.geoDistance(a, b) < .01) {
    g.pins = [{ ll: a, flag: S.flags[0], label: () => `${name(0)} & ${name(1)}` }]; g.arc = null;
    g.view = { lon: a[0], lat: Math.max(-45, Math.min(50, a[1])) - 6, k: 1.25 };
  } else {
    g.pins = [pinOf(0), pinOf(1)]; g.arc = [a, b];
    const mid = d3.geoInterpolate(a, b)(.5), half = d3.geoDistance(a, b) * 90 / Math.PI;
    g.view = g.viewFor({ type: "LineString", coordinates: [a, b] }, g.fr(), .62, 1.6, [mid[0], mid[1] - Math.max(0, Math.min(14, (84 - half) * .5))]);
  }
  g.draw();
}
// Category icons: a small globe turned to the region, the region's land in brand navy / ice blue.
function drawIcons(force) {
  if (!GEO.ok || $("v-setup").hidden) return;
  [...$("cats").querySelectorAll("canvas")].forEach((cv, i) => {
    const id = CATS[i].id, g = G.icons[i] || (G.icons[i] = makeGlobe(cv, true)), sz = g.size();
    if (!sz || (sz === 1 && g.drawn && !force)) return;
    g.tint = id === "global" ? "all" : TINT[id];
    g.view = { ...ICONVIEW[id], k: 1 };
    g.draw(); g.drawn = true;
  });
}
// ---------- homeland picker ----------
let pickFor = 0;
function openPicker(i) {
  pickFor = i; $("pk-q").value = "";
  clearTimeout(hudT); $("hud").hidden = true;   // a leftover HUD would sit on the sheet's title
  $("pk-t").textContent = `${name(i)}’s Homeland`;
  renderPicker();
  $("picker").hidden = false; $("pk-list").scrollTop = 0;
  document.documentElement.style.overflow = "hidden";
}
function closePicker() { $("picker").hidden = true; document.documentElement.style.overflow = ""; $("flag" + pickFor).focus({ preventScroll: true }); }
function renderPicker() {
  const raw = $("pk-q").value.trim(), q = norm(raw), cur = S.flags[pickFor];
  const row = c => `<button class="row" type="button" data-c="${c}">${flagOf(c)}<span class="rl">${esc(home(c).name)}</span>${c === cur ? icon("check").replace("<svg", '<svg class="tick"') : ""}</button>`;
  const hits = COUNTRIES.filter(([c, n]) => !q || norm(n).includes(q) || c === q);
  if (!hits.length) { $("pk-list").innerHTML = `<p class="none">No results for “${esc(raw)}”</p>`; setIndex([]); return; }
  let html = q ? "" : `<h3 class="gh">Current</h3><div class="group">${row(cur)}</div>`;
  const by = new Map();
  for (const [c, n] of hits) { const L = norm(n)[0].toUpperCase(); if (!by.has(L)) by.set(L, []); by.get(L).push(c); }
  for (const [L, cs] of by) html += `<h3 class="gh" data-l="${L}">${L}</h3><div class="group">${cs.map(row).join("")}</div>`;
  $("pk-list").innerHTML = html;
  setIndex(q ? [] : [...by.keys()]);
}
// A–Z index beside the list, as in Contacts: touch or drag a letter to jump to its section.
function setIndex(letters) {
  $("pk-idx").innerHTML = letters.map(L => `<span>${L}</span>`).join("");
  $("pk-idx").hidden = !letters.length;
  $("picker").querySelector(".psheet").classList.toggle("indexed", letters.length > 0);
}
let idxL = "";
function indexJump(e) {
  const rail = $("pk-idx"), spans = rail.children;
  if (!spans.length) return;
  const a = spans[0].getBoundingClientRect(), b = spans[spans.length - 1].getBoundingClientRect();
  const k = Math.max(0, Math.min(spans.length - 1, Math.floor((e.clientY - a.top) / ((b.bottom - a.top) / spans.length))));
  const L = spans[k].textContent;
  if (L === idxL) return;
  idxL = L;
  const h = $("pk-list").querySelector(`[data-l="${L}"]`);
  if (h) { $("pk-list").scrollTop = h.offsetTop - 6; haptic(); }
}
// Correct answers in a row for player i in this game (derived from S.ans, so it survives reloads and re-renders).
const streak = i => { let n = 0; for (let r = S.ans[i].length - 1; r >= 0; r--) { const a = S.ans[i][r]; if (!a) continue; if (!a.ok) break; n++; } return n; };
// A "+N" chip flies from the verdict to the score capsule in 320 ms; skipped under reduced motion.
function flyPts(to, pts) {
  const from = document.querySelector("#verdict .gain");
  if (reduceMotion() || !from || !to.animate) return;
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(), c = document.createElement("b");
  c.className = "fly"; c.textContent = "+" + pts; c.style.left = a.left + "px"; c.style.top = a.top + "px";
  document.body.appendChild(c);
  c.animate([{ transform: "none", opacity: 1 }, { transform: `translate(${b.left - a.left}px, ${b.top - a.top}px) scale(.7)`, opacity: 0 }],
    { duration: 320, easing: "cubic-bezier(.3,.7,.4,1)" }).onfinish = () => c.remove();
}
function renderCap() {
  const act = S.cur ? S.cur.p : -1;
  const side = i => `<div class="side${i ? " r" : ""}${i === act ? " on" : ""}${streak(i) >= 3 ? " hot" : ""}">${flagHTML(i)}<span class="who"><span class="nm">${esc(name(i))}</span><span class="dots" aria-label="${S.match.wins[i]} games won">${dotsHTML(i)}</span></span><b class="pts" id="pts${i}">${total(i)}</b>${streak(i) >= 3 ? `<span class="hot-n${S.phase === "answered" && act === i ? " new" : ""}" aria-label="${streak(i)} correct in a row">🔥${streak(i)}</span>` : ""}</div>`;
  $("cap").innerHTML = side(0) + `<div class="mid"><b>${Math.min(S.round + 1, ROUNDS)}/${ROUNDS}</b><span>Game ${S.gi + 1}</span></div>` + side(1);
}
function renderGame() {
  renderCap();
  const p = S.cur.p, q = byId.get(S.cur.id), T = TIER[q.t], c = matchCat();
  const ring = S.timer && S.phase === "question" && !S.cur.locked ? `<div class="ring" id="ring"><svg viewBox="0 0 36 36"><circle class="tr" cx="18" cy="18" r="15.5"/><circle class="pr" id="ring-p" cx="18" cy="18" r="15.5" stroke-dasharray="97.4" stroke-dashoffset="0"/></svg><span id="ring-s">${S.timer}</span></div>` : "";
  const winter = winterOn();
  $("turn").innerHTML = `${flagHTML(p)}<span class="who"><b>${esc(name(p))}</b><small>${winter ? `<span class="bib">Bib ${p + 1}</span>` : ""}${esc(c.name)}${S.match.mode ? " · " + MODES.find(m => m.id === S.match.mode).name : ""}</small></span><span class="lvl">${barsHTML(q.t)}${T.n} · ${T.p}</span>${ring}`;
  const hand = S.phase === "handoff";
  $("handoff").hidden = !hand; $("play").hidden = hand; $("turn").hidden = hand;
  if (hand) {
    clearInterval(tick);
    const firstTurn = S.gi === 0 && S.round === 0 && S.turn === 0;
    $("ho-flag").innerHTML = flagHTML(p);
    $("ho-name").textContent = `Pass to ${name(p)}`;
    $("ho-quip").textContent = "Ope, lemme just sneak right past your homeland.";
    $("ho-quip").hidden = !firstTurn;
    $("ho-sub").textContent = `${T.n} question on ${c.name}, ${pl(T.p)}. ${S.timer} seconds once you tap Start.`;
  } else {
    $("prompt").textContent = q.q;
    const locked = S.cur.locked, a = S.ans[p][S.round];
    $("choices").innerHTML = S.cur.opts.map((o, i) => {
      let cl = "opt", ic = "";
      if (locked) { if (o === q.a[0]) { cl += " ok"; ic = icon("check"); } else if (i === S.cur.pick) { cl += " bad"; ic = icon("x"); } else cl += " dim"; }
      else if (i === S.cur.pick) cl += " sel";
      return `<button type="button" class="${cl}" data-i="${i}"${locked ? " disabled" : ""} aria-pressed="${i === S.cur.pick}">${ic}<span>${esc(o)}</span></button>`;
    }).join("");
    $("lock").hidden = locked;
    $("lock").disabled = S.cur.pick == null;
    $("fb").hidden = !locked;
    if (locked) {
      $("verdict").className = "verdict " + (a.ok ? "ok" : "bad");
      $("verdict").innerHTML = a.ok ? `<span class="dot">${icon("check")}</span>Correct${winter ? raceChips(a, p) : ""}<span class="gain">+${a.pts}</span>` : `<span class="dot">${icon("x")}</span>${a.late ? "Time’s Up" : "Not Quite"}${winter ? `<span class="race out">${a.late ? "DNF" : "DSQ"}</span>` : ""}`;
      $("fact").innerHTML = `${a.ok ? "" : `<b>${esc(q.a[0])}.</b> `}${esc(q.f)}`;
      const last = S.turn === 1 && S.round === ROUNDS - 1;
      $("next").textContent = last ? (total(0) === total(1) ? "Tied! Go to the Shoot-Out" : `See Who Takes Game ${S.gi + 1}`) : `Pass to ${name(1 - p)}`;
    }
    // While the question is open only a prompt that says "Minnesota" itself counts: an option, or a place such as the
    // Northwest Angle, could point at the answer. Once it is answered, prompt, options and fact all count.
    if (S.cur.locked ? mentionsMN(q.q, q.a, q.f) : /\bMinnesota\b/i.test(q.q)) mnMoment("q:" + q.id, $("sheet"));
  }
  runClock();
}
function runClock() {
  clearInterval(tick);
  if (!S.timer || S.phase !== "question" || !S.cur || S.cur.locked || !S.cur.end) return;
  const upd = () => {
    const left = S.cur.end - Date.now(), f = Math.max(0, left / (S.timer * 1000));
    const pr = $("ring-p"), s = $("ring-s");
    if (pr) pr.setAttribute("stroke-dashoffset", String(97.4 * (1 - f)));
    if (s) s.textContent = Math.max(0, Math.ceil(left / 1000));
    if ($("ring")) $("ring").classList.toggle("low", left < 5000);
    if (left <= 0) { clearInterval(tick); lock(true); }
  };
  upd(); tick = setInterval(upd, 100);
}
function renderTB() {
  clearInterval(tick);
  const tb = S.tb, [ca, cb] = pairOf(tb.k), truth = greatCircle(ca, cb);
  $("tb-sub").textContent = tb.note || (S.gi === 2 * toWin() - 2 ? `Best of ${2 * toWin() - 1} comes down to this. No pressure.` : `Dead even at ${qpts(0)} : ${qpts(1)}. The closest guess takes game ${S.gi + 1}.`);
  $("tb-q").textContent = `How far is it from ${ca.n} to ${cb.n}?`;
  $("tb-rows").innerHTML = tb.order.map((i, j) => {
    let body = "", state = "";
    if (tb.win != null) state = `${fmt(tb.g[i].raw)} ${tb.g[i].unit}`;
    else if (j < tb.step) state = "Locked In";
    else if (j > tb.step) state = "Waiting";
    else body = `<div class="tbin"><input id="tbin" inputmode="numeric" pattern="[0-9]*" autocomplete="off" aria-label="${esc(name(i))}’s guess" placeholder="Distance">
      <div class="seg" role="radiogroup" aria-label="Unit">${["km", "mi"].map(u => `<button type="button" role="radio" data-u="${u}" aria-checked="${tb.unit[i] === u}">${u}</button>`).join("")}</div></div>
      <button class="btn prom" type="button" id="tblock">Lock In Guess</button>`;
    return `<div class="row tbrow"><div class="line">${flagHTML(i)}<b>${esc(name(i))}</b>${state ? `<span class="state${j < tb.step && tb.win == null ? " ok" : ""}">${esc(state)}</span>` : ""}</div>${body}</div>`;
  }).join("");
  const out = $("tb-out"), btn = $("tb-btn");
  out.hidden = tb.win == null;
  if (tb.win != null) {
    const off = i => `<div class="row">${flagHTML(i)}<span class="rl">${esc(name(i))}</span><span class="trail num">${fmt(Math.abs(tb.g[i].km - truth))} km off</span></div>`;
    const winErr = Math.abs(tb.g[tb.win].km - truth);
    const quip = winErr < 150 ? "Not too shabby—you basically live there." : winErr > 4000 ? "Uff da. Wrong hemisphere, bestie." : "";
    out.innerHTML = `<div class="row" style="display:block"><span class="sub">Straight-line distance</span><div class="big">${fmt(truth)} km</div><span class="sub">${fmt(truth / MI)} miles</span></div>${off(0)}${off(1)}<div class="row"><b class="rl">${esc(name(tb.win))} takes the bonus point</b></div>${quip ? `<div class="row"><span class="rl muted">${esc(quip)}</span></div>` : ""}`;
  }
  btn.hidden = tb.step < 2;
  btn.textContent = tb.win == null ? "Reveal Distance" : `See Who Takes Game ${S.gi + 1}`;
  if (GEO.ok) {
    if (!G.tb) G.tb = makeGlobe($("tb-globe"));
    const g = G.tb;
    g.cities = [{ n: ca.n, ll: [ca.lon, ca.lat] }, { n: cb.n, ll: [cb.lon, cb.lat] }];
    if (tb.win == null) g.arcT = 0; else if (!g.arcAnim) g.arcT = 1;
    // Centre a little off the route: a great circle through the centre of the view would draw as a straight line.
    const [A, B] = g.cities.map(c => c.ll), mid = d3.geoInterpolate(A, B)(.5), half = d3.geoDistance(A, B) * 90 / Math.PI;
    if (g.size()) { g.view = g.viewFor({ type: "LineString", coordinates: [A, B] }, g.fr(), .78, 3, [mid[0], mid[1] - Math.max(0, Math.min(13, (85 - half) * .5))]); g.draw(); }
  }
  const inp = $("tbin");
  if (inp) setTimeout(() => inp.focus({ preventScroll: true }), 0);
  if (mentionsMN(ca.n, cb.n)) mnMoment("tb:" + tb.k, document.querySelector("#v-tb .globecard"), "in");
}
function renderRes() {
  clearInterval(tick);
  const M = S.match, t = [total(0), total(1)], w = t[0] > t[1] ? 0 : 1, n = S.gi + 1, c = matchCat();
  $("res-title").textContent = M.over ? `${name(w)} Wins the Match` : `${name(w)} Takes Game ${n}`;
  $("nb-res").textContent = M.over ? "Match Over" : `Game ${n}`;
  $("res-sub").textContent = M.over ? `Best of ${2 * toWin() - 1} on ${c.name}, ${M.wins[w]} games to ${M.wins[1 - w]}.` : S.bonus[w] ? `${c.name}, settled by the shoot-out.` : `Category: ${c.name}`;
  const big = M.over ? M.wins : t;
  $("res-score").innerHTML = [0, 1].map(i => `<div class="p${i === w ? "" : " lose"}">${flagHTML(i)}<b>${esc(name(i))}</b><span class="n">${big[i]}</span></div>`).join(`<span class="colon">:</span>`)
    + `<p class="note">${M.over ? `Final game ${t[0]} : ${t[1]}${S.bonus[w] ? " after a shoot-out" : ""}` : `Game ${n} points`}</p>`;
  const lead = M.wins[0] === M.wins[1] ? -1 : M.wins[0] > M.wins[1] ? 0 : 1;
  const status = M.over ? `${esc(name(w))} takes the best of ${2 * toWin() - 1}.` : lead < 0 ? `All square. First to ${toWin()} games wins.` : `${esc(name(lead))} leads and needs ${toWin() - M.wins[lead]} more game${toWin() - M.wins[lead] === 1 ? "" : "s"}.`;
  const dry = !M.over && freshGames(M.cat, M.mode) < 1;
  $("series").innerHTML = `<div class="row mrow">${flagHTML(0)}<span class="mdots">${dotsHTML(0)}</span><b class="rl num">${M.wins[0]} : ${M.wins[1]}</b><span class="mdots r">${dotsHTML(1)}</span>${flagHTML(1)}</div>`
    + `<div class="row"><span class="rl">${status}</span></div>`
    + M.log.map((g, i) => `<div class="row"><span class="rl">Game ${i + 1}${g.so ? " · shoot-out" : ""}</span><span class="trail num">${g.s[0]} : ${g.s[1]}</span>${flagHTML(g.w)}</div>`).join("")
    + (dry ? `<div class="row red"><span class="rl">Every ${esc(c.name)} question on this iPhone has been played. Ask Claude for a new pack to keep going.</span></div>` : "")
    + `<button class="row act" id="share" type="button">Share Match Card</button>`
    + `<button class="row act" id="rebait" type="button">Replay the Victory Bait</button>`;
  const cell = (i, lv) => {
    const rs = S.ans[i].filter((a, r) => a && byId.get(S.qs[i][r]).t === lv);
    return `<span class="c"><small>${rs.filter(a => a.ok).length}/${PER}</small>${rs.reduce((s, a) => s + a.pts, 0)}</span>`;
  };
  $("tiers").innerHTML = `<div class="row cols head"><span></span>${[0, 1].map(i => `<span class="c">${flagHTML(i)}<span class="ell">${esc(name(i))}</span></span>`).join("")}</div>`
    + LEVELS.map(lv => `<div class="row cols"><span class="lv">${barsHTML(lv)}${TIER[lv].n}</span>${cell(0, lv)}${cell(1, lv)}</div>`).join("")
    + (S.bonus[0] + S.bonus[1] ? `<div class="row cols"><span>Shoot-out</span><span class="c">${S.bonus[0]}</span><span class="c">${S.bonus[1]}</span></div>` : "")
    + `<div class="row cols tot"><span>Total</span><span class="c num">${t[0]}</span><span class="c num">${t[1]}</span></div>`;
  $("rev-sum").textContent = `Show All ${ROUNDS * 2} Answers`;
  $("rev").innerHTML = [0, 1].map(i => `<div class="row ansh">${flagHTML(i)}${esc(name(i))}</div>` + S.qs[i].map((id, r) => {
    const q = byId.get(id), a = S.ans[i][r] || { pick: null, ok: false };
    return `<div class="row ans"><span class="mk ${a.ok ? "ok" : "bad"}">${icon(a.ok ? "check" : "x")}</span><p>${esc(q.q)}${q.map ? ` <span class="muted">(map)</span>` : ""}</p><small>${a.ok ? esc(q.a[0]) : `${a.pick == null ? "No answer" : esc(a.pick)} · it’s ${esc(q.a[0])}`}</small></div>`;
  }).join("")).join("");
  $("again").textContent = dry ? "Out of Fresh Questions" : M.over ? "New Match" : `Start Game ${n + 1}`;
  $("again").disabled = dry;
  $("endm").textContent = M.over ? "Change Players" : "End Match";
  if (S.baited !== S.game) { S.baited = S.game; bait(); }
}

// ---------- victory bait: plays for whoever wins a game ----------
// The bait wears the winner's flag: its colours are read off the flag emoji itself.
const PALS = new Map();
function flagColours(code) {
  if (PALS.has(code)) return PALS.get(code);
  let out = null;
  try {
    const cv = document.createElement("canvas"); cv.width = cv.height = 72;
    const x = cv.getContext("2d", { willReadFrequently: true });
    x.font = `56px ${EMOJI_FONT}`; x.textAlign = "center"; x.textBaseline = "middle";
    x.fillText(emoji(code), 36, 38);
    const d = x.getImageData(0, 0, 72, 72).data, bins = new Map();
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 230) continue;
      const k = (d[i] >> 5) << 6 | (d[i + 1] >> 5) << 3 | (d[i + 2] >> 5), b = bins.get(k) || [0, 0, 0, 0];
      b[0] += d[i]; b[1] += d[i + 1]; b[2] += d[i + 2]; b[3]++; bins.set(k, b);
    }
    const cols = [...bins.values()].filter(b => b[3] > 30).map(b => [b[0] / b[3], b[1] / b[3], b[2] / b[3], b[3]]).sort((a, b) => b[3] - a[3]), pick = [];
    for (const c of cols) if (pick.every(p => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) > 70)) pick.push(c);
    if (pick.length >= 2 && pick.some(c => chroma(c) > .25)) out = pick.slice(0, 4);
  } catch (e) {}
  PALS.set(code, out);
  return out;
}
// How colourful, not how saturated: near-black has no colour even when its channels differ.
const chroma = c => (Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2])) / 255;
const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
const hex = c => "#" + c.slice(0, 3).map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
// Brighten by raising HSL lightness, which keeps the hue and saturation (mixing in white would turn red pink).
const toHsl = c => {
  const [r, g, b] = c.slice(0, 3).map(v => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
};
const fromHsl = (h, s, l) => {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
};
const lift = (c, to) => { if (lum(c) >= to) return c; let [h, s, l] = toHsl(c); if (chroma(c) < .08) s = 0; while (l < .97 && lum(fromHsl(h, s, l)) < to) l += .02; return fromHsl(h, s, l); };
function baitColours(code) {
  const el = $("bait"), cols = flagColours(code);
  const set = (k, v) => el.style.setProperty(k, v);
  if (!cols) { for (const k of ["--k0", "--k1", "--k2", "--k1i", "--k2i", "--k1t", "--k2t"]) el.style.removeProperty(k); return ["#ffce00", "#dd0000", "#ffffff"]; }
  // k1: the brightest colour (it carries the big type), k2: the most colourful of the rest,
  // k0: the biggest remaining area that is not just a shade of k1 (else a deep shade of k2).
  const k1 = [...cols].sort((a, b) => lum(b) - lum(a))[0];
  const rest = cols.filter(c => c !== k1), k2 = [...rest].sort((a, b) => chroma(b) - chroma(a))[0];
  const own = rest.filter(c => c !== k2 && Math.hypot(c[0] - k1[0], c[1] - k1[1], c[2] - k1[2]) > 90).sort((a, b) => b[3] - a[3])[0];
  const k0 = own || k2.map((v, i) => (i < 3 ? v * .35 : v));
  set("--k0", hex(k0)); set("--k1", hex(k1)); set("--k2", hex(k2));
  set("--k1i", lum(k1) > .4 ? "#111" : "#fff"); set("--k2i", lum(k2) > .4 ? "#111" : "#fff");
  set("--k1t", hex(lift(k1, .3))); set("--k2t", hex(lift(k2, .2)));
  // confetti: the flag's colours, with black shown as silver so it reads on the dark stage
  return [hex(k1), hex(k2), own ? hex(lum(own) < .1 ? lift(own, .3) : own) : hex(k1)];
}
let countT = 0, raf = 0, baitMN = 0;
// The bait's big words: g games for the winner, s for the loser. Winter speaks race.
function baitWords(over, g, s, winter) {
  if (winter) return over ? (s === 0 ? [`${g}–0`, "SWEEP", "never even made the second run 💀"] : ["GOLD", "MEDAL", "top of the podium, no cap"])
    : g === 2 ? ["GREEN", "x2", "one more run and it’s over fr"] : ["GREEN", "LIGHT", "fastest down the hill ⛷️"];
  return over ? (s === 0 ? [`${g}–0`, "SWEEP", "didn’t win a single game 💀"] : ["GAME", "OVER", "series locked, no cap"])
    : g === 2 ? ["GG", "x2", "one more and it’s over fr"] : ["GG", "EZ", "light work, no cap"];
}
function bait() {
  const t = [total(0), total(1)], M = S.match, W = t[0] > t[1] ? 0 : 1, L = 1 - W, g = M.wins[W], s = M.wins[L], over = M.over, c = matchCat();
  const right = i => S.ans[i].filter(a => a && a.ok).length;
  const winter = winterOn(), [w1, w2, sub] = baitWords(over, g, s, winter);
  const perfect = right(W) === ROUNDS;   // egg: a flawless game earns the Cartographer stamp
  $("bt-g1").textContent = w1; $("bt-g2").textContent = w2; $("bt-sub").textContent = perfect ? `${ROUNDS} for ${ROUNDS}. Didn’t even need the map 🧭` : sub;
  for (const id of ["bt-g1", "bt-g2"]) $(id).classList.toggle("long", $(id).textContent.length > 3);
  $("bt-wn").textContent = name(W); $("bt-ln").textContent = name(L);
  $("bt-ws").textContent = "0"; $("bt-ls").textContent = "0";
  $("bt-cap").textContent = over ? `Series ${g}–${s}. Pack it up, bestie 💅` : g === 2 ? `Series ${g}–${s}. Not looking good, bestie 💅` : "It’s giving… second place, bestie 💅";
  if (S.bonus[W] && S.tb && S.tb.err) {
    $("bt-b1").innerHTML = "Dead even on <em>questions</em>";
    $("bt-b2").innerHTML = `then lost the shoot-out by <em>${fmt(Math.abs(S.tb.err[0] - S.tb.err[1]))}&nbsp;km</em>`;
  } else {
    $("bt-b1").innerHTML = winter ? "Same <em>course</em>." : "Same <em>category</em>.";
    $("bt-b2").innerHTML = winter ? "<em>Different</em> speed." : "<em>Different</em> league.";
  }
  $("bt-wf").innerHTML = flagHTML(W).replace(/^<span class="flag"/, "<span"); $("bt-lf").innerHTML = flagHTML(L).replace(/^<span class="flag"/, "<span");
  $("bt-wr").textContent = `${right(W)}/${ROUNDS} right`; $("bt-lr").textContent = `${right(L)}/${ROUNDS} right`;
  // the loser's misses, easiest first: those hurt the most
  const miss = S.qs[L].map((id, r) => ({ q: byId.get(id), a: S.ans[L][r] })).filter(x => x.a && !x.a.ok).sort((x, y) => x.q.t - y.q.t).slice(0, 3);
  $("bt-rc").innerHTML = miss.length ? miss.map((x, n) => `<div class="rc" style="--d:${(0.35 + n * 0.75).toFixed(2)}s;--r:${[-2.5, 1.8, -1.2][n]}deg">${x.q.map && GEO.ok ? `<canvas data-q="${esc(x.q.id)}"></canvas>` : ""}<div><p class="rc-tier">${x.q.t === LEVELS[0] ? "Only a Medium one 💀" : TIER[x.q.t].n + " question"}</p><p class="rc-q">${esc(x.q.q)}</p><p class="rc-you">you said <s>${x.a.pick == null ? "nothing, time ran out" : esc(x.a.pick)}</s></p><p class="rc-real">it’s ${esc(x.q.a[0])}</p></div><b class="rc-stamp">${winter ? "DSQ" : "Wrong"}</b></div>`).join("")
    : `<div class="rc" style="--d:.35s;--r:-1.5deg"><div><p class="rc-tier">Zero wrong answers</p><p class="rc-q">Perfect game and still took the L.</p><p class="rc-real">Couldn’t even guess a distance 💀</p></div></div>`;
  $("bt-stamp").textContent = perfect ? "Cartographer" : over && winter ? "Crystal Globe" : over ? (s === 0 ? "Clean sweep" : "Skill issue") : g === 2 ? "Skill issue x2" : "Skill issue";
  $("bt-stamp").classList.toggle("gold", perfect);
  $("bt-stamp").classList.toggle("crystal", !perfect && over && winter);
  $("bt-rh").textContent = winter ? "Missed gates" : "The receipts";
  $("bt-tkl").textContent = winter ? "Live from the finish" : "Breaking";
  $("bt-pod").hidden = !winter;
  if (winter) { $("bt-p1").textContent = name(W); $("bt-p2").textContent = name(L); }
  const [byeEnd, byeMid] = bye(S.flags[W]);
  $("bt-bye").textContent = `${over ? byeEnd : byeMid}, ${name(L)} 👋`;
  $("bt-chain").textContent = over ? `Ratio + L + skill issue + touch ${winter ? "snow" : "a map"}` : `Ratio + L + skill issue + ${toWin() - g} more to go`;
  $("bt-fs").textContent = `Game ${S.gi + 1} on ${c.name}: ${name(W)} ${t[W]} : ${t[L]} ${name(L)}, series ${g}–${s}`;
  $("bt-again").textContent = over ? "Run it back?" : `Game ${S.gi + 2}, If You Dare`;
  const tk = winter ? (over
    ? `${name(W)} takes the Crystal Globe, ${g}–${s} +++ ${home(S.flags[W]).name} on top of the podium +++ Green light all the way +++ ${name(L)} straddled a gate +++`
    : `${name(W)} wins run ${S.gi + 1} +++ Standings: ${name(W)} ${g} : ${s} ${name(L)} +++ Fastest down the hill +++ ${name(L)} still looking for the line +++`)
    : over
    ? `${name(W)} wins the best of ${2 * toWin() - 1}, ${g}–${s} +++ ${home(S.flags[W]).name} takes the series +++ GG EZ +++ Experts confirm: skill issue +++ ${name(L)} has left the chat +++`
    : `${name(W)} wins game ${S.gi + 1} +++ Series: ${name(W)} ${g} : ${s} ${name(L)} +++ GG EZ +++ Experts confirm: skill issue +++ ${name(L)} still in denial +++`;
  $("bt-tk1").textContent = tk; $("bt-tk2").textContent = tk;
  const cols = baitColours(S.flags[W]);
  $("bt-cf").innerHTML = Array.from({ length: 42 }, (_, i) => `<i${winter && i % 2 ? ' class="fl"' : ""} style="left:${(Math.random() * 100).toFixed(1)}%;--c:${cols[i % 3]};--s:${(2.4 + Math.random() * 1.8).toFixed(2)}s;--d:${(Math.random() * 1.6).toFixed(2)}s;--x:${(Math.random() * 160 - 80).toFixed(0)}px;--rot:${(Math.random() * 900 - 450).toFixed(0)}deg"></i>`).join("");
  const el = $("bait");
  el.classList.remove("play"); el.hidden = false; void el.offsetWidth; el.classList.add("play");
  document.documentElement.classList.add("baiting");
  document.documentElement.style.overflow = "hidden";
  for (const cv of el.querySelectorAll("canvas[data-q]")) {
    const f = feature(byId.get(cv.dataset.q)), mg = makeGlobe(cv);
    if (f && mg.size()) { mg.hit = f; mg.view = mg.viewFor(f, mg.fr(), .34); mg.draw(); }
  }
  clearTimeout(countT); cancelAnimationFrame(raf); clearTimeout(baitMN);
  countT = setTimeout(() => countUp(t[W], t[L]), reduceMotion() ? 0 : 2450);
  if (!reduceMotion() && miss.some(x => mentionsMN(x.q.q, x.q.a[0], x.a.pick))) baitMN = setTimeout(() => mnMoment(null, document.querySelector("#bait .ticker")), 8100);
  $("bt-skip").focus({ preventScroll: true });
}
function countUp(w, l) {
  const t0 = performance.now();
  const step = now => {
    const f = reduceMotion() ? 1 : Math.min(1, (now - t0) / 900), e = 1 - (1 - f) ** 3;
    $("bt-ws").textContent = Math.round(w * e); $("bt-ls").textContent = Math.round(l * e);
    if (f < 1) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
}
// Skip drops straight to the static finale, close hides the overlay.
function baitSkip() { clearTimeout(countT); cancelAnimationFrame(raf); clearTimeout(baitMN); if (mnRun) mnStop(); $("bait").classList.remove("play"); $("bt-close").focus({ preventScroll: true }); }
function baitClose() { baitSkip(); $("bait").hidden = true; document.documentElement.classList.remove("baiting"); document.documentElement.style.overflow = SCREENS[S.phase] === "v-game" ? "hidden" : ""; }
const nextAfterGame = () => (S.match.over ? startMatch() : startGame());

// ---------- share card (1200x630 PNG, offline-capable) ----------
const rrect = (x, px, py, w, h, r) => {
  x.beginPath(); x.moveTo(px + r, py);
  x.arcTo(px + w, py, px + w, py + h, r); x.arcTo(px + w, py + h, px, py + h, r);
  x.arcTo(px, py + h, px, py, r); x.arcTo(px, py, px + w, py, r); x.closePath();
};
const fitText = (x, s, max) => {
  if (x.measureText(s).width <= max) return s;
  let out = s;
  while (out.length > 1 && x.measureText(out + "…").width > max) out = out.slice(0, -1);
  return out + "…";
};
let sharing = false;
async function shareCard() {
  if (sharing || !S.match) return;
  sharing = true;
  try {
    if (document.fonts && document.fonts.load) { try { await document.fonts.load('700 96px "Plus Jakarta Sans"'); } catch (e) {} }
    const cv = document.createElement("canvas"); cv.width = 1200; cv.height = 630;
    const x = cv.getContext("2d"), M = S.match, c = matchCat();
    x.fillStyle = "#002d5d"; x.fillRect(0, 0, 1200, 630);
    // Decode self-contained mark with crisp white outer keyline so the navy ring separates from #002d5d
    const sym = $("i-mark");
    if (sym) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="360" height="360">${sym.innerHTML.replace("var(--mark-ring,none)", "rgba(255,255,255,.92)")}</svg>`;
      const img = new Image();
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
      try { await img.decode(); } catch (e) {}
      x.font = '700 96px "Plus Jakarta Sans",-apple-system,system-ui,sans-serif';
      if ("letterSpacing" in x) x.letterSpacing = "-2px";
      const wm = "GeoKuledge", tw = x.measureText(wm).width, gap = 34, mw = 180, lx = (1200 - (mw + gap + tw)) / 2;
      if (img.complete && img.naturalWidth) x.drawImage(img, lx, 118, mw, mw);
      x.fillStyle = "#ffffff"; x.textAlign = "left"; x.textBaseline = "alphabetic";
      x.fillText(wm, lx + mw + gap, 242);
      if ("letterSpacing" in x) x.letterSpacing = "0px";
    }
    // Category & format header
    x.font = '700 21px system-ui,-apple-system,"SF Pro Text",sans-serif';
    if ("letterSpacing" in x) x.letterSpacing = "2.4px";
    x.fillStyle = "rgba(255,255,255,.76)"; x.textAlign = "center"; x.textBaseline = "middle";
    x.fillText(`BEST OF ${2 * toWin() - 1} · ${c.name.toUpperCase()}`, 600, 366);
    if ("letterSpacing" in x) x.letterSpacing = "0px";
    // Center colon
    x.font = '700 50px ui-rounded,"SF Pro Rounded",system-ui,-apple-system,sans-serif';
    x.fillStyle = "rgba(255,255,255,.55)"; x.fillText(":", 600, 464);
    // Left & right player capsules
    const lead = M.wins[0] === M.wins[1] ? -1 : M.wins[0] > M.wins[1] ? 0 : 1;
    for (const i of [0, 1]) {
      const L = i === 0, px = L ? 96 : 626, py = 412, pw = 478, ph = 108, hi = lead === i;
      rrect(x, px, py, pw, ph, 28);
      x.fillStyle = "rgba(255,255,255,.07)"; x.fill();
      x.lineWidth = 1.8; x.strokeStyle = hi ? "rgba(244,196,48,.75)" : "rgba(255,255,255,.22)"; x.stroke();
      // Score badge flanking center colon
      const bx = L ? px + pw - 90 : px + 16, by = py + 18;
      rrect(x, bx, by, 74, 72, 18);
      x.fillStyle = hi ? "#f4c430" : "rgba(255,255,255,.15)"; x.fill();
      x.font = '700 44px ui-rounded,"SF Pro Rounded",system-ui,-apple-system,sans-serif';
      x.fillStyle = hi ? "#0b192c" : "#ffffff"; x.textAlign = "center"; x.textBaseline = "middle";
      x.fillText(String(M.wins[i]), bx + 37, by + 38);
      // Flag emoji
      x.font = `42px ${EMOJI_FONT}`; x.fillText(emoji(S.flags[i]), L ? px + 44 : px + pw - 44, py + 56);
      // Player name
      const tx = L ? px + 84 : px + pw - 84;
      x.font = '700 28px system-ui,-apple-system,"SF Pro Text",sans-serif';
      x.fillStyle = "#ffffff"; x.textAlign = L ? "left" : "right"; x.textBaseline = "alphabetic";
      x.fillText(fitText(x, name(i), 278), tx, py + 50);
      // Win dots (Star Gold #F4C430 filled vs unfilled)
      for (let k = 0; k < toWin(); k++) {
        const dx = L ? tx + 8 + k * 24 : tx - 8 - k * 24, dy = py + 76, won = k < M.wins[i];
        x.beginPath(); x.arc(dx, dy, 7.5, 0, 2 * Math.PI);
        if (won) { x.fillStyle = "#f4c430"; x.fill(); }
        else { x.lineWidth = 2; x.strokeStyle = "rgba(255,255,255,.34)"; x.stroke(); }
      }
    }
    const blob = await new Promise(res => cv.toBlob(res, "image/png"));
    if (!blob) return;
    const file = new File([blob], "geokuledge-match.png", { type: "image/png" });
    if (navigator.canShare && navigator.share) {
      let ok = false;
      try { ok = navigator.canShare({ files: [file] }); } catch (e) { ok = false; }
      if (ok) {
        try { await navigator.share({ files: [file], title: "GeoKuledge" }); return; }
        catch (e) { if (e && e.name === "AbortError") return; }
      }
    }
    const url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = "geokuledge-match.png";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    hud("Match Card Saved");
  } finally { sharing = false; }
}

// ---------- alert and HUD ----------
let onYes = null;
function ask({ title, msg = "", yes, style = "red", input = false, fn }) {
  $("al-t").textContent = title;
  $("al-m").textContent = msg; $("al-m").hidden = !msg;
  const inp = $("al-in"); inp.hidden = !input; inp.value = ""; inp.removeAttribute("aria-invalid");
  $("al-yes").textContent = yes; $("al-yes").className = style;
  $("al-no").className = style === "red" ? "def" : "";
  onYes = fn; $("alert").hidden = false;
  (input ? inp : $("al-no")).focus();
}
const closeAlert = () => { $("alert").hidden = true; onYes = null; };
let hudT = 0;
function hud(text) { $("hud-t").textContent = text; $("hud").hidden = false; clearTimeout(hudT); hudT = setTimeout(() => { $("hud").hidden = true; }, 1700); }

// ---------- Minnesota moment ----------
// Madison is from Minnesota. Whenever it comes up (the word itself or a Minnesota place) a common loon, the state
// bird, surfaces on a water line made of the UI's own edge, paddles across under the North Star and dives.
// It never hints at an answer: while a question is open only a prompt that names Minnesota itself sets it off;
// options, Minnesota places and the fun fact wait until the answer is in. It plays once per question.
const MN = /\b(Minnesota|Minneapolis|Saint Paul|St\. Paul|Duluth|Twin Cities|Mall of America|Northwest Angle|Lake Itasca)\b/i;
const MN_LINES = ["Madison’s home turf", "Uff da.", "Land of 10,000 Lakes", "Ope!", "The North Star State", "Hotdish country", "Loon spotted", "L’Étoile du Nord", "Home-field advantage unlocked"];
const mentionsMN = (...txt) => MN.test(txt.flat().filter(Boolean).join(" \n "));
const mnDone = new Set();
let mnRun = null;
function mnStop() {
  if (!mnRun) return;
  const run = mnRun; mnRun = null;
  cancelAnimationFrame(run.raf); run.ts.forEach(clearTimeout); run.anims.forEach(a => a.cancel());
  $("mn").hidden = true;
}
// key: plays once per key (null plays every time). edge: "top" swims on the anchor's top edge, "in" inside its foot.
// from: an element the caption grows out of (and stands in for while it plays), instead of floating above the loon.
function mnMoment(key, anchor, edge = "top", from = null) {
  if (key != null) { if (mnDone.has(key)) return false; mnDone.add(key); }
  if (!anchor || !anchor.getClientRects().length || anchor.closest("[hidden]")) return false;
  mnStop();
  const el = $("mn"), rm = reduceMotion(), run = mnRun = { anims: [], ts: [], raf: 0 };
  let n = 0;
  try { n = parseInt(localStorage.getItem(KEY + ".mn"), 10) || 0; localStorage.setItem(KEY + ".mn", String(n + 1)); } catch (e) {}
  $("mn-t").textContent = MN_LINES[n % MN_LINES.length];
  el.classList.toggle("on-dark", !!anchor.closest(".bait"));   // the victory bait is always dark
  el.hidden = false;
  const LW = 54, arcP = $("mn-arc-p");
  const place = () => {
    const r = anchor.getBoundingClientRect();
    if (!r.width || anchor.closest("[hidden]")) return 0;
    const inset = Math.min(46, r.width * .14), span = r.width - 2 * inset, y = edge === "top" ? r.top : r.bottom - 12, c = from ? from.getBoundingClientRect() : null;
    el.style.setProperty("--y", `${y.toFixed(1)}px`);
    el.style.setProperty("--cx", `${(c ? c.left + c.width / 2 : r.left + r.width / 2).toFixed(1)}px`);
    el.style.setProperty("--capy", `${(c ? c.top + c.height / 2 : y).toFixed(1)}px`);
    el.style.setProperty("--l", `${(r.left + inset).toFixed(1)}px`); el.style.setProperty("--w", `${span.toFixed(1)}px`);
    const f = Math.max(0, span - LW), x0 = LW * .48, x1 = f + LW * .7;
    arcP.setAttribute("d", `M${x0.toFixed(1)} 39Q${((x0 + x1) / 2).toFixed(1)} 8 ${x1.toFixed(1)} 41`);
    return span;
  };
  const w = place();
  if (!w) { mnStop(); return false; }
  // stay glued to the edge if it moves (the answer sheet grows when the fact appears), stop if it goes away
  const follow = () => { if (mnRun !== run) return; if (!place()) return mnStop(); run.raf = requestAnimationFrame(follow); };
  run.raf = requestAnimationFrame(follow);
  const D = rm ? 1500 : 2600, far = Math.max(0, w - LW);
  const go = (id, frames, o = {}) => run.anims.push((typeof id === "string" ? $(id) : id).animate(frames, { duration: D, fill: "both", ...o }));
  const T = from ? "translate(-50%,-50%)" : "translate(-50%,calc(-100% - 36px))";
  if (from) go(from, [{ opacity: 1 }, { opacity: 0, offset: .1 }, { opacity: 0, offset: .88 }, { opacity: 1 }]);
  if (rm) {
    // Reduce Motion: 1.5 s (0.25 in / 1.0 hold / 0.25 out). No swim, no dive, no arc, no splash.
    go("mn-cap", [{ opacity: 0, transform: T }, { opacity: 1, offset: .167 }, { opacity: 1, offset: .833 }, { opacity: 0, transform: T }]);
    go("mn-lake", [{ opacity: 0 }, { opacity: 1, offset: .167 }, { opacity: 1, offset: .833 }, { opacity: 0 }]);
    go("mn-swim", [{ transform: `translateX(${(far / 2).toFixed(1)}px)` }, { transform: `translateX(${(far / 2).toFixed(1)}px)` }]);
    go("mn-loon", [{ transform: "none" }, { transform: "none" }]);
    go("mn-star", [{ transform: "none" }, { transform: "none" }]);
    for (const id of ["mn-wake", "mn-r1", "mn-r2", "mn-arc-p", "mn-d1", "mn-d2"]) go(id, [{ opacity: 0 }, { opacity: 0 }]);
  } else {
    const up = "cubic-bezier(.2,.9,.3,1)", glide = "cubic-bezier(.45,0,.55,1)";
    const len = `${(arcP.getTotalLength() || Math.max(80, far)).toFixed(1)}px`;
    arcP.style.strokeDasharray = len;
    go("mn-lake", [{ opacity: 1 }, { opacity: 1 }]);
    go("mn-cap", [
      { opacity: 0, transform: `${T} translateY(10px) scale(.94)` },
      { opacity: 0, transform: `${T} translateY(10px) scale(.94)`, offset: .06, easing: up },
      { opacity: 1, transform: T, offset: .17 }, { opacity: 1, transform: T, offset: .8, easing: "ease-in" },
      { opacity: 0, transform: `${T} translateY(-4px)`, offset: .94 }, { opacity: 0, transform: `${T} translateY(-4px)` }]);
    // the North Star twinkles in, then glints once more
    go("mn-star", [
      { transform: "scale(.2) rotate(-120deg)" }, { transform: "scale(.2) rotate(-120deg)", offset: .08, easing: up },
      { transform: "scale(1.16) rotate(6deg)", offset: .2 }, { transform: "none", offset: .27 },
      { transform: "none", offset: .48 }, { transform: "scale(1.14) rotate(45deg)", offset: .56 }, { transform: "rotate(90deg)", offset: .65 }, { transform: "rotate(90deg)" }]);
    // golden stroke path revealed behind the loon during the glide (0.6–1.8 s), fading before settle
    go("mn-arc-p", [
      { opacity: 0, strokeDashoffset: len }, { opacity: 0, strokeDashoffset: len, offset: .21 },
      { opacity: .95, strokeDashoffset: len, offset: .231, easing: glide },
      { opacity: .95, strokeDashoffset: "0px", offset: .692 },
      { opacity: .85, strokeDashoffset: "0px", offset: .75 },
      { opacity: 0, strokeDashoffset: "0px", offset: .9 }, { opacity: 0, strokeDashoffset: "0px" }]);
    // surface where it starts, glide across (to 1.8 s), dive at the far end (1.8–2.26 s)
    go("mn-swim", [
      { transform: "translateX(0px)" }, { transform: "translateX(0px)", offset: .12, easing: glide },
      { transform: `translateX(${far.toFixed(1)}px)`, offset: .692 },
      { transform: `translateX(${(far + 5).toFixed(1)}px)`, offset: .87 }, { transform: `translateX(${(far + 5).toFixed(1)}px)` }]);
    go("mn-loon", [
      { transform: "translateY(30px) rotate(-18deg)", easing: up }, { transform: "none", offset: .13 },
      { transform: "translateY(-1px) rotate(-1.5deg)", offset: .28 }, { transform: "rotate(1deg)", offset: .44 },
      { transform: "translateY(-1px) rotate(-1deg)", offset: .58 }, { transform: "none", offset: .692, easing: "cubic-bezier(.55,0,.9,.55)" },
      { transform: "translateY(30px) rotate(40deg)", offset: .87 }, { transform: "translateY(30px) rotate(40deg)" }]);
    go("mn-wake", [
      { opacity: 0, transform: "scaleX(.2)" }, { opacity: 0, transform: "scaleX(.2)", offset: .14 },
      { opacity: 1, transform: "scaleX(1)", offset: .28 }, { opacity: 1, transform: "scaleX(1)", offset: .65 },
      { opacity: 0, transform: "scaleX(.6)", offset: .74 }, { opacity: 0, transform: "scaleX(.6)" }]);
    // rings on the water where it surfaces and where it dives + two splash drops at the dive point (1.8–2.3 s)
    const diveX = far + LW * .7;
    $("mn-r1").style.left = `${(LW * .55).toFixed(1)}px`; $("mn-r2").style.left = `${diveX.toFixed(1)}px`;
    $("mn-d1").style.left = $("mn-d2").style.left = `${(8 + diveX).toFixed(1)}px`;
    const ring = [{ opacity: 0, transform: "scale(.2)" }, { opacity: 1, transform: "scale(.5)", offset: .18 }, { opacity: 0, transform: "scale(1.5)" }];
    go("mn-r1", ring, { duration: 950, delay: 80, easing: "ease-out" });
    go("mn-r2", ring, { duration: 850, delay: D * .7, easing: "ease-out" });
    go("mn-d1", [{ opacity: 0, transform: "translate(0,4px) scale(.4)" }, { opacity: 1, transform: "translate(-9px,-14px) scale(1)", offset: .42 }, { opacity: 0, transform: "translate(-16px,3px) scale(.5)" }], { duration: 500, delay: 1800, easing: "ease-out" });
    go("mn-d2", [{ opacity: 0, transform: "translate(0,4px) scale(.4)" }, { opacity: 1, transform: "translate(10px,-18px) scale(1.05)", offset: .46 }, { opacity: 0, transform: "translate(18px,3px) scale(.5)" }], { duration: 500, delay: 1800, easing: "ease-out" });
  }
  // a two-tap twinkle the moment the loon breaks the surface
  run.ts.push(setTimeout(() => { haptic(); run.ts.push(setTimeout(haptic, 110)); }, rm ? 0 : 280));
  run.ts.push(setTimeout(() => { if (mnRun === run) mnStop(); }, D + (rm ? 40 : 300)));
  return true;
}

// ---------- events ----------
for (const i of [0, 1]) {
  $("name" + i).addEventListener("input", e => { S.names[i] = e.target.value; save(); if (G.hero) G.hero.draw(); });
  $("flag" + i).addEventListener("click", () => openPicker(i));
  $("cty" + i).addEventListener("click", () => openPicker(i));
}
$("name0").addEventListener("keydown", e => { if (e.key === "Enter") $("name1").focus(); });
$("name1").addEventListener("keydown", e => { if (e.key === "Enter") e.target.blur(); });
$("cats").addEventListener("click", e => { const b = e.target.closest("[data-cat]"); if (!b || b.dataset.cat === S.cat) return; S.cat = b.dataset.cat; haptic(); render(); });
$("pk-q").addEventListener("input", renderPicker);
// Swipe the sheet down by its grabber or title bar to dismiss it, as with any iOS sheet.
{
  const sheet = $("picker").querySelector(".psheet");
  let y0 = 0, t0 = 0, dy = 0, pid = null;
  const down = e => { if (e.target.closest("button")) return; pid = e.pointerId; y0 = e.clientY; t0 = performance.now(); dy = 0; sheet.style.transition = "none"; try { e.currentTarget.setPointerCapture(pid); } catch (x) {} };
  const move = e => {
    if (e.pointerId !== pid) return;
    dy = Math.max(0, e.clientY - y0);
    sheet.style.transform = `translateY(${dy}px)`;
    $("picker").style.backgroundColor = `rgba(0,0,0,${(.3 * (1 - Math.min(1, dy / sheet.offsetHeight))).toFixed(3)})`;
  };
  const up = e => {
    if (e.pointerId !== pid) return;
    pid = null;
    const v = dy / Math.max(1, performance.now() - t0), done = dy > 110 || (v > .5 && dy > 24);
    sheet.style.transition = "transform .24s cubic-bezier(.2,.9,.2,1)";
    sheet.style.transform = done ? "translateY(100%)" : "";
    if (!done) $("picker").style.backgroundColor = "";
    setTimeout(() => { sheet.style.transition = ""; if (done) { closePicker(); sheet.style.transform = ""; $("picker").style.backgroundColor = ""; } }, 240);
  };
  for (const h of [sheet.querySelector(".grab"), sheet.querySelector(".phead")]) {
    h.addEventListener("pointerdown", down); h.addEventListener("pointermove", move);
    h.addEventListener("pointerup", up); h.addEventListener("pointercancel", up);
  }
}
$("pk-idx").addEventListener("pointerdown", e => { idxL = ""; e.preventDefault(); try { $("pk-idx").setPointerCapture(e.pointerId); } catch (x) {} indexJump(e); });
$("pk-idx").addEventListener("pointermove", e => { if (e.buttons || e.pointerType === "touch") indexJump(e); });
$("pk-x").addEventListener("click", closePicker);
$("picker").addEventListener("click", e => {
  if (e.target === $("picker")) return closePicker();
  const b = e.target.closest("[data-c]");
  if (!b) return;
  S.flags[pickFor] = b.dataset.c; haptic(); closePicker(); render();
});
$("timer").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; S.timer = +b.dataset.t; haptic(); render(); });
// Match length: a detent control. Tap, drag across it (one haptic tick per detent), or keyboard (click).
const setLen = b => { if (!b || b.disabled || +b.dataset.to === toWin()) return; S.to = +b.dataset.to; haptic(); render(); };
$("len").addEventListener("click", e => setLen(e.target.closest("#len button")));
$("len").addEventListener("pointerdown", e => { $("len").setPointerCapture(e.pointerId); setLen(e.target.closest("#len button")); });
// Dragging snaps by x position (vertical drift and fast flicks still land) and stops at the longest playable length.
$("len").addEventListener("pointermove", e => {
  if (!$("len").hasPointerCapture(e.pointerId)) return;
  const bs = [...$("len").querySelectorAll("button")], r = $("len").getBoundingClientRect();
  let i = Math.max(0, Math.min(bs.length - 1, Math.floor((e.clientX - r.left) / r.width * bs.length)));
  while (i > 0 && bs[i].disabled) i--;
  setLen(bs[i]);
});
$("modes").addEventListener("click", e => { const b = e.target.closest("button"); if (!b || b.disabled) return; S.mode = b.dataset.m || null; haptic(); render(); });
// Egg: five quick taps on the setup globe sail to Null Island (0°N 0°E), where nobody lives, then back home.
// In Winter they sail to the North Pole instead.
function eggSpot(winter) {
  return winter ? { ll: [0, 90], lat: 90, flag: "🎅", label: "North Pole · Santa’s workshop" } : { ll: [0, 0], lat: 0, flag: "🛟", label: "Null Island · pop. 0" };
}
let nullTaps = 0, nullTapT = null, nullBackT = null;
$("hero-globe").addEventListener("click", () => {
  clearTimeout(nullTapT); nullTapT = setTimeout(() => { nullTaps = 0; }, 900);
  if (++nullTaps < 5 || !G.hero || !GEO.ok) return;
  nullTaps = 0; haptic();
  const g = G.hero, e = eggSpot(winterOn());
  g.pins = [{ ll: e.ll, flag: e.flag, label: () => e.label }]; g.arc = null;
  g.fly({ lon: 0, lat: e.lat, k: 1.6 }, g.fr(), reduceMotion() ? 0 : 1400);
  clearTimeout(nullBackT); nullBackT = setTimeout(drawHero, 4500);
});
$("geo-retry").addEventListener("click", async () => { if (!GEO.done) return; GEO.done = false; render(); await loadGeo(); drawIcons(true); render(); });
$("go").addEventListener("click", startMatch);
$("ho-go").addEventListener("click", startClock);
$("choices").addEventListener("click", e => { const b = e.target.closest("button"); if (b) choose(+b.dataset.i); });
$("lock").addEventListener("click", () => lock(false));
$("next").addEventListener("click", next);
const endMatch = () => ask({ title: "End This Match?", msg: "The match score is lost. Names, flags, settings and question history stay.", yes: "End Match", fn: toSetup });
$("quit").addEventListener("click", endMatch);
$("endm").addEventListener("click", () => (S.match && !S.match.over ? endMatch() : toSetup()));
$("again").addEventListener("click", nextAfterGame);
$("series").addEventListener("click", e => {
  if (e.target.closest("#rebait")) bait();
  else if (e.target.closest("#share")) shareCard();
});
$("rev-wrap").addEventListener("toggle", () => {
  if ($("rev-wrap").open && [0, 1].some(i => S.qs[i].some((id, r) => { const q = byId.get(id), a = S.ans[i][r]; return mentionsMN(q.q, q.a[0], a && a.pick); })))
    mnMoment("rev:" + S.game, $("again"));
});
$("credit").addEventListener("click", () => mnMoment(null, $("go"), "top", $("credit")));
$("copy").addEventListener("click", async () => {
  const code = exportCode();
  try { await navigator.clipboard.writeText(code); hud("History Code Copied"); }
  catch (e) { ask({ title: "Copy This Code", msg: code, yes: "Done", style: "blue", fn: () => {} }); }
});
$("import").addEventListener("click", () => ask({ title: "Import History Code", msg: "Paste the code from Copy History Code on the other device or version. Questions in it won’t be asked again here.", yes: "Import", style: "blue", input: true,
  fn: () => {
    const n = importCode($("al-in").value);
    if (n < 0) { $("al-in").setAttribute("aria-invalid", "true"); return false; }
    render(); hud(n ? `${n} Played Question${n === 1 ? "" : "s"} Imported` : "Already Up to Date");
  } }));
$("reset").addEventListener("click", () => ask({ title: "Reset Question History?", msg: "Every question becomes available again, so repeats are possible. Only do this for new players.", yes: "Reset", fn: () => { S.seen = []; S.seenTB = []; render(); hud("History Reset"); } }));
$("al-no").addEventListener("click", closeAlert);
$("al-yes").addEventListener("click", () => { const fn = onYes; if (fn && fn() === false) return; closeAlert(); });
$("al-in").addEventListener("keydown", e => { if (e.key === "Enter") $("al-yes").click(); });
$("tb-rows").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.id === "tblock") return lockGuess();
  if (b.dataset.u) { const keep = $("tbin") ? $("tbin").value : ""; S.tb.unit[S.tb.order[S.tb.step]] = b.dataset.u; render(); if ($("tbin")) $("tbin").value = keep; }
});
$("tb-rows").addEventListener("keydown", e => { if (e.key === "Enter" && e.target.id === "tbin") lockGuess(); });
$("tb-btn").addEventListener("click", () => { if (S.tb.win == null) reveal(); else endGame(); });
$("bt-skip").addEventListener("click", baitSkip);
$("bt-close").addEventListener("click", baitClose);
$("bt-again").addEventListener("click", () => { baitClose(); nextAfterGame(); });
// Motion can always be cut short: a tap lands the globe immediately.
document.addEventListener("pointerdown", () => { if (G.game && G.game.finish) G.game.finish(); }, true);
document.addEventListener("keydown", e => {
  if (!$("alert").hidden) { if (e.key === "Escape") closeAlert(); return; }
  if (!$("picker").hidden) { if (e.key === "Escape") closePicker(); return; }
  if (!$("bait").hidden) { if (e.key === "Escape") $("bait").classList.contains("play") ? baitSkip() : baitClose(); return; }
  if (e.target.matches("input")) return;
  if (S.phase === "question" && /^[1-4]$/.test(e.key)) choose(+e.key - 1);
  else if (S.phase === "question" && e.key === "Enter" && S.cur.pick != null) { e.preventDefault(); lock(false); }
  else if (S.phase === "answered" && e.key === "Enter" && document.activeElement === document.body) { e.preventDefault(); next(); }
  else if (S.phase === "handoff" && e.key === "Enter" && document.activeElement === document.body) { e.preventDefault(); startClock(); }
});
// Collapse the large title into a glass bar while scrolling, like a native navigation bar.
for (const [h, bar] of [["#v-setup .lt", "nb-setup"], ["#res-title", "nb-res"]]) {
  const el = document.querySelector(h);
  if (el && "IntersectionObserver" in window) new IntersectionObserver(([en]) => $(bar).classList.toggle("on", !en.isIntersecting && !el.closest("[hidden]")), { threshold: 0 }).observe(el);
}
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { PAL = null; for (const g of [G.hero, G.game, G.tb]) if (g) g.draw(); drawIcons(true); });
let rsT = 0;
window.addEventListener("resize", () => { clearTimeout(rsT); rsT = setTimeout(() => { drawHero(); drawIcons(true); refit(); if (S.phase === "tiebreak") renderTB(); }, 120); });
const sheetObs = "ResizeObserver" in window ? new ResizeObserver(() => refit()) : null;

// ---------- boot ----------
async function boot(data) {
  const saved = loadSaved();
  const valid = p => !!p && p.v === 4 && Array.isArray(p.seen) && Array.isArray(p.seenTB) && Array.isArray(p.flags) && p.flags.every(f => HOME.has(f)) && !!CAT[p.cat]
    && Array.isArray(p.qs) && p.qs.every(a => Array.isArray(a) && a.every(id => byId.has(id))) && (!p.cur || byId.has(p.cur.id)) && (!p.tb || (p.tb.k >= 0 && p.tb.k < TB_N))
    && (p.phase === "setup" || (!!p.match && Array.isArray(p.match.log) && !!CAT[p.match.cat]));
  const prev = valid(data) ? data : valid(saved.live) ? saved.live : null;
  S = prev || fresh(saved);
  if (S.phase === "question" && S.cur && !S.cur.locked && S.timer) S.cur.end = Date.now() + S.timer * 1000;
  render();
  await loadGeo();
  G.game = makeGlobe($("globe"));
  if (sheetObs) sheetObs.observe($("sheet"));
  render();
  if (SCREENS[S.phase] === "v-game") camera();
}
if (window.claude && window.claude.hot && typeof window.claude.hot.snapshot === "function") window.claude.hot.snapshot(() => S);
if (window.claude && window.claude.hot && typeof window.claude.hot.ready === "function") window.claude.hot.ready(boot);
else boot(window.claude && window.claude.hot ? window.claude.hot.data || {} : {});
// Offline support when installed from a real web server (not inside the Claude viewer).
if ("serviceWorker" in navigator && window.isSecureContext && window.top === window.self && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register("sw.js").catch(() => {});
}

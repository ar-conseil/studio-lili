// Lecture d'un agenda au format iCalendar (.ics), tel que le donne le lien public d'un calendrier iCloud (10/12/2026).
// Sans bibliothèque et sans rien de propre à Deno (testé par node : outils/tests-agenda/).
// Ce qui est compris : rendez-vous avec heure ou sur la journée, fuseaux horaires (TZID au nom IANA, comme Apple),
// répétitions (RRULE : quotidienne, hebdomadaire, mensuelle, annuelle, avec INTERVAL, COUNT, UNTIL, BYDAY, BYMONTHDAY,
// BYMONTH, BYSETPOS simple), dates retirées (EXDATE), occurrences modifiées (RECURRENCE-ID), rendez-vous annulés.
// Les heures sont calculées dans le fuseau du rendez-vous, donc justes de part et d'autre du changement d'heure.

export type Evenement = {
  uid: string;
  debut: string;        // ISO UTC (« 2026-12-10T08:00:00.000Z ») ; sur la journée : « 2026-12-10 »
  fin: string;          // fin exclue ; sur la journée : lendemain du dernier jour
  journee: boolean;
  titre: string;
  lieu: string | null;
  notes: string | null;
  repete: boolean;
};

type Prop = { nom: string; params: Record<string, string>; valeur: string };
type Moment = { naif: number; tz: string | null; utc: boolean; date: boolean };   // naif = heure murale écrite en UTC
type Brut = { props: Record<string, Prop[]> };

const ZONE_DEFAUT = "Europe/Paris";
const JOUR = 86400000;
const JOURS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

// ---------- Lecture des lignes ----------
function lignes(texte: string): string[] {
  return texte.replace(/\r\n/g, "\n").replace(/\r/g, "\n").replace(/\n[ \t]/g, "").split("\n").filter((l) => l.length);
}
function propriete(l: string): Prop | null {
  let guill = false, i = 0;
  for (; i < l.length; i++) { const c = l[i]; if (c === '"') guill = !guill; else if (c === ":" && !guill) break; }
  if (i >= l.length) return null;
  const tete = l.slice(0, i), valeur = l.slice(i + 1);
  const morceaux: string[] = []; let cur = ""; guill = false;
  for (const c of tete) { if (c === '"') { guill = !guill; continue; } if (c === ";" && !guill) { morceaux.push(cur); cur = ""; } else cur += c; }
  morceaux.push(cur);
  const params: Record<string, string> = {};
  for (const m of morceaux.slice(1)) { const j = m.indexOf("="); if (j > 0) params[m.slice(0, j).toUpperCase()] = m.slice(j + 1); }
  return { nom: morceaux[0].toUpperCase(), params, valeur };
}
export function texteIcs(v: string): string {
  return v.replace(/\\([\\;,nN])/g, (_m, c) => (c === "n" || c === "N" ? "\n" : c)).trim();
}
function blocs(texte: string): { nomCalendrier: string | null; evenements: Brut[] } {
  const res: Brut[] = []; let cur: Brut | null = null, prof = 0, nomCalendrier: string | null = null;
  for (const l of lignes(texte)) {
    const p = propriete(l); if (!p) continue;
    if (p.nom === "BEGIN") { if (p.valeur.toUpperCase() === "VEVENT" && !cur) { cur = { props: {} }; prof = 0; } else if (cur) prof++; continue; }
    if (p.nom === "END") { if (cur && prof === 0 && p.valeur.toUpperCase() === "VEVENT") { res.push(cur); cur = null; } else if (cur) prof--; continue; }
    if (!cur) { if (p.nom === "X-WR-CALNAME" && !nomCalendrier) nomCalendrier = texteIcs(p.valeur); continue; }
    if (prof > 0) continue;   // VALARM et autres sous-blocs : ignorés
    (cur.props[p.nom] ||= []).push(p);
  }
  return { nomCalendrier, evenements: res };
}

// ---------- Dates et fuseaux ----------
const formats = new Map<string, Intl.DateTimeFormat>();
function zoneValide(tz: string | null | undefined): string {
  if (!tz) return ZONE_DEFAUT;
  const t = tz.replace(/^\/+/, "");
  try { new Intl.DateTimeFormat("en-US", { timeZone: t }); return t; } catch { return ZONE_DEFAUT; }
}
function decalage(tz: string, utcMs: number): number {   // heure murale - UTC, en ms
  let f = formats.get(tz);
  if (!f) { f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }); formats.set(tz, f); }
  const p: Record<string, number> = {};
  for (const x of f.formatToParts(new Date(utcMs))) if (x.type !== "literal") p[x.type] = +x.value;
  return Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second) - Math.floor(utcMs / 1000) * 1000;
}
export function murVersUtc(naif: number, tz: string): number {
  const z = zoneValide(tz);
  let g = naif - decalage(z, naif);
  g = naif - decalage(z, g);
  return g;
}
function lireMoment(p: Prop | undefined): Moment | null {
  if (!p) return null;
  const v = p.valeur.trim().split(",")[0];
  const m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
  if (!m) return null;
  const date = !m[4] || p.params.VALUE === "DATE";
  const naif = Date.UTC(+m[1], +m[2] - 1, +m[3], date ? 0 : +m[4], date ? 0 : +m[5], date ? 0 : +(m[6] || 0));
  return { naif, tz: m[7] ? null : (p.params.TZID || null), utc: !!m[7], date };
}
function momentsListe(ps: Prop[] | undefined): Moment[] {
  const res: Moment[] = [];
  for (const p of ps || []) for (const v of p.valeur.split(",")) { const m = lireMoment({ ...p, valeur: v }); if (m) res.push(m); }
  return res;
}
const enUtc = (m: Moment, tzEvt: string) => m.utc ? m.naif : murVersUtc(m.naif, m.tz || tzEvt);
const jourIso = (naif: number) => new Date(naif).toISOString().slice(0, 10);
function duree(v: string): number {
  const m = v.match(/^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if (!m) return 0;
  const ms = (+(m[2] || 0) * 7 + +(m[3] || 0)) * JOUR + (+(m[4] || 0) * 3600 + +(m[5] || 0) * 60 + +(m[6] || 0)) * 1000;
  return m[1] === "-" ? -ms : ms;
}

// ---------- Répétitions ----------
type Regle = { freq: string; interval: number; count: number | null; until: Moment | null; byday: { n: number; j: number }[]; bymonthday: number[]; bymonth: number[]; bysetpos: number[]; wkst: number };
function lireRegle(v: string): Regle | null {
  const r: Record<string, string> = {};
  for (const x of v.split(";")) { const i = x.indexOf("="); if (i > 0) r[x.slice(0, i).toUpperCase()] = x.slice(i + 1); }
  if (!["DAILY", "WEEKLY", "MONTHLY", "YEARLY"].includes(r.FREQ)) return null;
  const nombres = (s?: string) => (s ? s.split(",").map(Number).filter((n) => Number.isFinite(n) && n !== 0) : []);
  return {
    freq: r.FREQ, interval: Math.max(1, +r.INTERVAL || 1), count: r.COUNT ? Math.max(0, +r.COUNT) : null,
    until: r.UNTIL ? lireMoment({ nom: "UNTIL", params: {}, valeur: r.UNTIL }) : null,
    byday: (r.BYDAY || "").split(",").map((x) => x.trim().toUpperCase().match(/^([+-]?\d{1,2})?(SU|MO|TU|WE|TH|FR|SA)$/)).filter(Boolean).map((m) => ({ n: m![1] ? +m![1] : 0, j: JOURS.indexOf(m![2]) })),
    bymonthday: nombres(r.BYMONTHDAY), bymonth: nombres(r.BYMONTH), bysetpos: nombres(r.BYSETPOS), wkst: Math.max(0, JOURS.indexOf((r.WKST || "MO").toUpperCase())),
  };
}
const dansMois = (a: number, m: number) => new Date(Date.UTC(a, m + 1, 0)).getUTCDate();
// Jours (1..31) d'un mois qui répondent à BYDAY (avec rang : 2MO = deuxième lundi, -1FR = dernier vendredi)
function joursParByday(a: number, m: number, byday: { n: number; j: number }[]): number[] {
  const n = dansMois(a, m), res = new Set<number>();
  for (const b of byday) {
    const liste: number[] = [];
    for (let d = 1; d <= n; d++) if (new Date(Date.UTC(a, m, d)).getUTCDay() === b.j) liste.push(d);
    if (!b.n) liste.forEach((d) => res.add(d));
    else { const d = b.n > 0 ? liste[b.n - 1] : liste[liste.length + b.n]; if (d) res.add(d); }
  }
  return [...res].sort((x, y) => x - y);
}
function joursParMonthday(a: number, m: number, l: number[]): number[] {
  const n = dansMois(a, m);
  return [...new Set(l.map((d) => (d > 0 ? d : n + d + 1)).filter((d) => d >= 1 && d <= n))].sort((x, y) => x - y);
}
const filtrePos = <T>(l: T[], pos: number[]) => !pos.length ? l : pos.map((p) => (p > 0 ? l[p - 1] : l[l.length + p])).filter((x) => x !== undefined);

// Toutes les occurrences (heure murale « naïve ») d'une règle, jusqu'à une borne ; la première est le début lui-même.
export function occurrences(debut: number, r: Regle, borne: number, max = 3000): number[] {
  const d0 = new Date(debut), h = debut - Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth(), d0.getUTCDate());
  const limiteUntil = r.until ? r.until.naif + (r.until.date ? JOUR - 1 : 0) : Infinity;
  const res: number[] = []; let vus = 0;
  const pousser = (t: number) => {
    if (t < debut) return true;
    if (t > limiteUntil || (r.count !== null && vus >= r.count)) return false;
    vus++; if (t <= borne) res.push(t); return true;
  };
  for (let periode = 0, tours = 0; tours < max; periode += r.interval, tours++) {
    let candidats: number[] = [];
    if (r.freq === "DAILY") {
      const t = debut + periode * JOUR, d = new Date(t);
      if ((!r.bymonth.length || r.bymonth.includes(d.getUTCMonth() + 1)) && (!r.byday.length || r.byday.some((b) => b.j === d.getUTCDay()))) candidats = [t];
    } else if (r.freq === "WEEKLY") {
      const decal = (d0.getUTCDay() - r.wkst + 7) % 7, semaine = debut - h - decal * JOUR + periode * 7 * JOUR;
      const jours = r.byday.length ? r.byday.map((b) => (b.j - r.wkst + 7) % 7) : [decal];
      candidats = [...new Set(jours)].sort((a, b) => a - b).map((k) => semaine + k * JOUR + h);
    } else if (r.freq === "MONTHLY") {
      const tot = d0.getUTCMonth() + periode, a = d0.getUTCFullYear() + Math.floor(tot / 12), m = tot % 12;
      if (!r.bymonth.length || r.bymonth.includes(m + 1)) {
        let jours = r.bymonthday.length ? joursParMonthday(a, m, r.bymonthday) : r.byday.length ? joursParByday(a, m, r.byday) : (d0.getUTCDate() <= dansMois(a, m) ? [d0.getUTCDate()] : []);
        if (r.bymonthday.length && r.byday.length) { const bd = joursParByday(a, m, r.byday); jours = jours.filter((d) => bd.includes(d)); }
        candidats = filtrePos(jours, r.bysetpos).map((d) => Date.UTC(a, m, d) + h);
      }
      if (Date.UTC(a, m, 1) > borne) break;
    } else {
      const a = d0.getUTCFullYear() + periode, mois = r.bymonth.length ? r.bymonth.map((x) => x - 1) : [d0.getUTCMonth()];
      for (const m of mois.sort((x, y) => x - y)) {
        const jours = r.bymonthday.length ? joursParMonthday(a, m, r.bymonthday) : r.byday.length && r.bymonth.length ? joursParByday(a, m, r.byday) : (d0.getUTCDate() <= dansMois(a, m) ? [d0.getUTCDate()] : []);
        candidats.push(...jours.map((d) => Date.UTC(a, m, d) + h));
      }
      candidats = filtrePos(candidats, r.bysetpos);
      if (Date.UTC(a, 0, 1) > borne) break;
    }
    for (const t of candidats) if (!pousser(t)) return res;
    if (candidats.length && candidats[candidats.length - 1] > borne) return res;
    if (r.freq === "DAILY" && debut + periode * JOUR > borne) return res;
    if (r.freq === "WEEKLY" && debut + periode * 7 * JOUR > borne + 7 * JOUR) return res;
  }
  return res;
}

// ---------- Tout ensemble ----------
const une = (b: Brut, n: string) => (b.props[n] || [])[0];
export function lireIcs(texte: string, du: Date, au: Date): { nom: string | null; evenements: Evenement[]; total: number } {
  const { nomCalendrier, evenements } = blocs(texte);
  const debutFen = du.getTime(), finFen = au.getTime();
  const modifies = new Map<string, Set<string>>();   // uid -> occurrences remplacées (clé : début UTC ou jour)
  for (const b of evenements) {
    const rid = lireMoment(une(b, "RECURRENCE-ID")), uid = une(b, "UID")?.valeur || "";
    if (!rid) continue;
    const tz = zoneValide(une(b, "DTSTART")?.params.TZID);
    (modifies.get(uid) || modifies.set(uid, new Set()).get(uid)!).add(rid.date ? jourIso(rid.naif) : String(enUtc(rid, tz)));
  }
  const res: Evenement[] = [];
  for (const b of evenements) {
    if ((une(b, "STATUS")?.valeur || "").toUpperCase() === "CANCELLED") continue;
    const ds = lireMoment(une(b, "DTSTART")); if (!ds) continue;
    const uid = une(b, "UID")?.valeur || "", tz = zoneValide(ds.tz), journee = ds.date;
    const de = lireMoment(une(b, "DTEND")), du_ = une(b, "DURATION");
    let longueur = de ? (journee ? de.naif - ds.naif : enUtc(de, tz) - enUtc(ds, tz)) : du_ ? duree(du_.valeur) : (journee ? JOUR : 0);
    if (longueur < 0) longueur = 0;
    if (journee && longueur < JOUR) longueur = JOUR;
    const regle = une(b, "RRULE") && !une(b, "RECURRENCE-ID") ? lireRegle(une(b, "RRULE")!.valeur) : null;
    const exclus = new Set(momentsListe(b.props.EXDATE).map((m) => (journee ? jourIso(m.naif) : String(enUtc(m, tz)))));
    const remplaces = modifies.get(uid);
    // Borne murale : fin de la fenêtre + un jour (fuseaux), début de la fenêtre - durée
    const naifs = regle ? occurrences(ds.naif, regle, finFen + JOUR) : [ds.naif];
    const titre = texteIcs(une(b, "SUMMARY")?.valeur || "") || "Sans titre";
    const lieu = une(b, "LOCATION") ? texteIcs(une(b, "LOCATION")!.valeur) || null : null;
    const notes = une(b, "DESCRIPTION") ? texteIcs(une(b, "DESCRIPTION")!.valeur).slice(0, 600) || null : null;
    for (const n of naifs) {
      if (journee) {
        const cle = jourIso(n);
        if (regle && (exclus.has(cle) || remplaces?.has(cle))) continue;
        const debutUtc = murVersUtc(n, tz), finUtc = murVersUtc(n + longueur, tz);
        if (finUtc <= debutFen || debutUtc >= finFen) continue;
        res.push({ uid, debut: cle, fin: jourIso(n + longueur), journee: true, titre, lieu, notes, repete: !!regle });
      } else {
        const t = ds.utc ? n : murVersUtc(n, tz);
        if (regle && (exclus.has(String(t)) || remplaces?.has(String(t)))) continue;
        if (t + longueur <= debutFen || t >= finFen || (longueur === 0 && t < debutFen)) continue;
        res.push({ uid, debut: new Date(t).toISOString(), fin: new Date(t + longueur).toISOString(), journee: false, titre, lieu, notes, repete: !!regle || !!une(b, "RECURRENCE-ID") });
      }
    }
  }
  res.sort((a, b) => (a.debut < b.debut ? -1 : a.debut > b.debut ? 1 : 0));
  return { nom: nomCalendrier, evenements: res, total: evenements.length };
}

// Lien collé par Lili : webcal:// (iCloud) devient https:// ; seuls les hôtes d'agendas connus sont acceptés (le serveur
// ne va pas lire n'importe quelle adresse).
export const HOTES_AGENDA = /(^|\.)(icloud\.com|calendar\.google\.com|outlook\.live\.com|outlook\.office365\.com)$/i;
export function normaliserLien(brut: string): URL | null {
  let s = (brut || "").trim();
  if (!s) return null;
  s = s.replace(/^webcals?:\/\//i, "https://");
  let u: URL;
  try { u = new URL(s); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443")) return null;
  if (!HOTES_AGENDA.test(u.hostname)) return null;
  return u;
}

// Agenda personnel de Lili (10/12/2026, demande d'Antonin : « un onglet agenda avec l'agenda personnel de Lili, qui est
// dans Apple Calendar »). Lecture seule. Lili seule, avec son code. Deux sources :
//  - son agenda Google (calendrier principal de la boîte Gmail reliée au studio, droit calendar.events.readonly déjà
//    accordé pour le résumé du matin) : c'est lui que le Calendrier de son iPhone affiche (compte Gmail) ;
//  - au besoin, des agendas iCloud par leur lien public (table agendas_externes).
//  POST { action: "ajouter", lien, nom?, couleur? } -> { id, nom, evenements }   lien vérifié puis gardé (jamais renvoyé)
//  POST { action: "evenements", du, au }            -> { evenements: [...], agendas: [{ id, erreur }] }
// Rien des rendez-vous n'est gardé en base : ils sont relus à chaque ouverture de l'onglet (gardés 5 minutes en mémoire).
// Prudence : seuls les hôtes d'agendas connus (iCloud, et Google ou Outlook au besoin), https, 3 redirections au plus
// (chacune revérifiée), 10 secondes, 5 Mo au plus.
// deno-lint-ignore-file no-explicit-any
import { appelant, base, cors, estLili, json } from "../_partage/commun.ts";
import { jetonAcces } from "../_partage/google.ts";
import { lireIcs, normaliserLien, HOTES_AGENDA } from "../_partage/ics.ts";

const MAX_OCTETS = 5 * 1024 * 1024;
const cache = new Map<string, { t: number; texte: string }>();

async function telecharger(lien: string): Promise<string> {
  const c = cache.get(lien);
  if (c && Date.now() - c.t < 5 * 60 * 1000) return c.texte;
  let u = normaliserLien(lien);
  if (!u) throw new Error("Ce lien n'est pas celui d'un agenda iCloud");
  for (let i = 0; i < 4; i++) {
    const rep = await fetch(u.href, { redirect: "manual", signal: AbortSignal.timeout(10000), headers: { "User-Agent": "studio-agenda/1.0", Accept: "text/calendar, */*" } });
    if (rep.status >= 300 && rep.status < 400) {
      const suite = rep.headers.get("location"); await rep.body?.cancel();
      const v = suite ? new URL(suite, u) : null;
      if (!v || v.protocol !== "https:" || !HOTES_AGENDA.test(v.hostname)) throw new Error("L'agenda renvoie vers une adresse inattendue");
      u = v; continue;
    }
    if (rep.status === 404 || rep.status === 403) { await rep.body?.cancel(); throw new Error("Agenda introuvable : le partage public a peut-être été coupé sur l'iPhone"); }
    if (!rep.ok) { await rep.body?.cancel(); throw new Error(`L'agenda ne répond pas (erreur ${rep.status})`); }
    const lecteur = rep.body!.getReader(); const morceaux: Uint8Array[] = []; let n = 0;
    for (;;) {
      const { done, value } = await lecteur.read(); if (done) break;
      n += value.length; if (n > MAX_OCTETS) { await lecteur.cancel(); throw new Error("Agenda trop volumineux"); }
      morceaux.push(value);
    }
    const tout = new Uint8Array(n); let k = 0; for (const m of morceaux) { tout.set(m, k); k += m.length; }
    const texte = new TextDecoder().decode(tout);
    if (!/BEGIN:VCALENDAR/i.test(texte)) throw new Error("Ce lien ne donne pas un agenda");
    cache.set(lien, { t: Date.now(), texte });
    return texte;
  }
  throw new Error("Trop de redirections");
}

// Boîte Gmail de Lili (propriétaire la plus ancienne), comme le résumé du matin ; null si absente ou sans droit d'agenda
async function compteGoogle(db: any) {
  const { data: lili } = await db.from("personnes").select("id").eq("role", "proprietaire").order("cree_le").limit(1).maybeSingle();
  if (!lili) return null;
  const { data: c } = await db.from("comptes_mail").select("*").eq("personne_id", lili.id).order("cree_le").limit(1).maybeSingle();
  if (!c || !/calendar/.test(String(c.droits ?? ""))) return null;
  return c;
}
// Rendez-vous du calendrier principal Google sur la période (répétitions déjà dépliées par Google), au format de ics.ts
async function agendaGoogle(db: any, c: any, du: Date, au: Date) {
  const jeton = await jetonAcces(db, c), res: any[] = [];
  let page = "";
  for (let i = 0; i < 5; i++) {
    const p = new URLSearchParams({ timeMin: du.toISOString(), timeMax: au.toISOString(), singleEvents: "true", orderBy: "startTime", maxResults: "500" });
    if (page) p.set("pageToken", page);
    const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${p}`, { headers: { Authorization: `Bearer ${jeton}` }, signal: AbortSignal.timeout(10000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(r.status === 403 ? "Google refuse la lecture de l'agenda : reliez la boîte Gmail à nouveau (page Mails)" : `Google : ${j?.error?.message ?? r.status}`);
    for (const e of j.items ?? []) {
      if (e.status === "cancelled" || !e.start) continue;
      const journee = !!e.start.date;
      res.push({ uid: e.id, journee, titre: String(e.summary || "Sans titre").slice(0, 200), lieu: e.location ? String(e.location).slice(0, 200) : null,
        notes: e.description ? String(e.description).replace(/<[^>]+>/g, " ").replace(/\s+\n/g, "\n").slice(0, 600) : null, repete: !!e.recurringEventId,
        debut: journee ? e.start.date : new Date(e.start.dateTime).toISOString(), fin: journee ? (e.end?.date ?? e.start.date) : new Date(e.end?.dateTime ?? e.start.dateTime).toISOString() });
    }
    page = j.nextPageToken ?? ""; if (!page) break;
  }
  return res;
}

const dateOk = (s: unknown) => typeof s === "string" && !isNaN(Date.parse(s));
const couleurOk = (s: unknown) => typeof s === "string" && /^#[0-9a-f]{6}$/i.test(s);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const db = base();
  const qui = await appelant(db, req);
  if (!estLili(qui)) return json({ erreur: "Réservé à Lili, avec son code" }, 403);
  let corps: any = {};
  try { corps = await req.json(); } catch { /* corps vide */ }

  if (corps.action === "ajouter") {
    const u = normaliserLien(String(corps.lien || ""));
    if (!u) return json({ erreur: "Collez le lien de partage du calendrier (il commence par webcal:// et contient icloud.com)" }, 400);
    let lu;
    try { lu = lireIcs(await telecharger(u.href), new Date(Date.now() - 90 * 86400000), new Date(Date.now() + 365 * 86400000)); }
    catch (e) { return json({ erreur: (e as Error).message }, 400); }
    const { count } = await db.from("agendas_externes").select("id", { count: "exact", head: true });
    const nom = String(corps.nom || "").trim().slice(0, 60) || lu.nom || "Agenda personnel";
    const { data, error } = await db.from("agendas_externes").insert({
      nom, lien: u.href, couleur: couleurOk(corps.couleur) ? corps.couleur : "#5B7DB1", ordre: count ?? 0,
      nb_evenements: lu.total, lu_le: new Date().toISOString(),
    }).select("id, nom").single();
    if (error) return json({ erreur: error.message }, 500);
    return json({ id: data.id, nom: data.nom, evenements: lu.total });
  }

  if (corps.action === "evenements") {
    if (!dateOk(corps.du) || !dateOk(corps.au)) return json({ erreur: "Période invalide" }, 400);
    const du = new Date(corps.du), au = new Date(corps.au);
    if (au <= du || au.getTime() - du.getTime() > 120 * 86400000) return json({ erreur: "Période trop longue (120 jours au plus)" }, 400);
    const { data: agendas, error } = await db.from("agendas_externes").select("id, lien").eq("actif", true);
    if (error) return json({ erreur: error.message }, 500);
    const etats: { id: string; erreur: string | null }[] = [];
    const evenements: any[] = [];
    const google = await compteGoogle(db);
    const lectureGoogle = !google ? Promise.resolve() : agendaGoogle(db, google, du, au).then((l) => {
      l.forEach((e) => evenements.push({ ...e, agenda_id: "google" })); etats.push({ id: "google", erreur: null });
    }, (e) => { etats.push({ id: "google", erreur: (e as Error).name === "TimeoutError" ? "Google n'a pas répondu à temps" : (e as Error).message }); });
    await Promise.all([lectureGoogle].concat((agendas || []).map(async (a: any) => {
      try {
        const lu = lireIcs(await telecharger(a.lien), du, au);
        lu.evenements.forEach((e) => evenements.push({ ...e, agenda_id: a.id }));
        etats.push({ id: a.id, erreur: null });
        await db.from("agendas_externes").update({ lu_le: new Date().toISOString(), derniere_erreur: null, nb_evenements: lu.total }).eq("id", a.id);
      } catch (e) {
        const m = (e as Error).name === "TimeoutError" ? "L'agenda n'a pas répondu à temps" : (e as Error).message;
        etats.push({ id: a.id, erreur: m });
        await db.from("agendas_externes").update({ derniere_erreur: m.slice(0, 200) }).eq("id", a.id);
      }
    })));
    evenements.sort((x, y) => (x.debut < y.debut ? -1 : x.debut > y.debut ? 1 : 0));
    return json({ evenements, agendas: etats, google: google ? { email: google.email } : null });
  }

  return json({ erreur: "Action inconnue" }, 400);
});

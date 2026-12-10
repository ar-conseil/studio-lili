// Agenda personnel de Lili (10/12/2026, demande d'Antonin : « un onglet agenda avec l'agenda personnel de Lili, qui est
// dans Apple Calendar »). Lecture seule. Lili seule, avec son code. Deux sources :
//  - son agenda Google (calendrier principal de la boîte Gmail reliée au studio) : c'est lui que le Calendrier de son
//    iPhone affiche (compte Gmail). Lu avec le droit calendar.events.readonly (accordé pour le résumé du matin) ;
//    modifié avec calendar.events (demandé depuis le 10/12/2026, boîte à relier à nouveau une fois) : ajouter, modifier,
//    supprimer, toujours sur un geste de Lili. Google renvoie le changement à l'iPhone tout seul ;
//  - au besoin, des agendas iCloud par leur lien public (table agendas_externes).
//  POST { action: "ajouter", lien, nom?, couleur? } -> { id, nom, evenements }   lien vérifié puis gardé (jamais renvoyé)
//  POST { action: "evenements", du, au }            -> { evenements: [...], agendas: [{ id, erreur }],
//                                                       google: {email, ecriture, liste, agendas: [{id: "g:…", nom, couleur, affiche}]} | null }
//  POST { action: "creer", rdv }                    -> { evenement }   rdv = { titre, journee, debut, fin, lieu?, notes?, invites?, visio? }
//  POST { action: "modifier", id, rdv }             -> { evenement }   (une occurrence d'une série : seulement elle)
//  POST { action: "supprimer", id, prevenir? }      -> { ok }
// Invités (10/12/2026, demande d'Antonin : « inviter tous ses contacts pour des visio, création d'un lien automatiquement ») :
// rdv.invites = adresses choisies par Lili (carnet de la page Mails), rdv.visio = lien Google Meet créé par Google. Google
// envoie lui-même l'invitation (et l'annulation) depuis le compte de Lili, seulement quand elle enregistre ou supprime.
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
const voitListe = (c: any) => /calendar\.calendarlist|\/auth\/calendar(\.readonly)?(\s|$)/.test(String(c?.droits ?? "") + " ");
const ecriture = (c: any) => String(c?.droits ?? "").split(/\s+/).some((d) => /\/auth\/calendar(\.events)?$/.test(d));
// Rendez-vous Google au format de ics.ts
function versEvenement(e: any, agenda = "google") {
  const journee = !!e.start?.date;
  return { uid: e.id, journee, titre: String(e.summary || "Sans titre").slice(0, 200), lieu: e.location ? String(e.location).slice(0, 200) : null,
    notes: e.description ? String(e.description).replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " ").slice(0, 2000) : null, repete: !!e.recurringEventId,
    debut: journee ? e.start.date : new Date(e.start.dateTime).toISOString(), fin: journee ? (e.end?.date ?? e.start.date) : new Date(e.end?.dateTime ?? e.start.dateTime).toISOString(), agenda_id: agenda,
    visio: e.hangoutLink || (e.conferenceData?.entryPoints ?? []).find((x: any) => x.entryPointType === "video")?.uri || null,
    invites: (e.attendees ?? []).filter((a: any) => !a.self && !a.resource).map((a: any) => ({ email: a.email, nom: a.displayName || null, reponse: a.responseStatus || null })),
    organisateur: e.organizer?.self !== false };
}
const jourOk = (s: unknown) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
// Corps envoyé à Google à partir de ce que Lili a écrit (heures en ISO, journées en AAAA-MM-JJ, fin exclue)
function versGoogle(r: any) {
  const titre = String(r?.titre ?? "").trim().slice(0, 300);
  if (!titre) throw new Error("Donnez un titre au rendez-vous");
  const corps: any = { summary: titre, location: String(r.lieu ?? "").trim().slice(0, 300), description: String(r.notes ?? "").slice(0, 8000) };
  if (Array.isArray(r.invites)) {
    const vus = new Set<string>();
    corps.attendees = r.invites.map((x: unknown) => String(x ?? "").trim().toLowerCase()).filter((x: string) => /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(x) && !vus.has(x) && vus.add(x)).slice(0, 60).map((email: string) => ({ email }));
  }
  if (r.visio) corps.conferenceData = { createRequest: { requestId: crypto.randomUUID(), conferenceSolutionKey: { type: "hangoutsMeet" } } };
  if (r.journee) {
    if (!jourOk(r.debut) || !jourOk(r.fin) || r.fin <= r.debut) throw new Error("Dates invalides");
    corps.start = { date: r.debut, dateTime: null }; corps.end = { date: r.fin, dateTime: null };
  } else {
    if (!dateOk(r.debut) || !dateOk(r.fin) || Date.parse(r.fin) <= Date.parse(r.debut)) throw new Error("L'heure de fin doit être après l'heure de début");
    corps.start = { dateTime: new Date(r.debut).toISOString(), timeZone: "Europe/Paris", date: null };
    corps.end = { dateTime: new Date(r.fin).toISOString(), timeZone: "Europe/Paris", date: null };
  }
  return corps;
}
async function google(db: any, c: any, methode: string, chemin: string, corps?: unknown) {
  const jeton = await jetonAcces(db, c);
  const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events${chemin}`, {
    method: methode, signal: AbortSignal.timeout(10000),
    headers: { Authorization: `Bearer ${jeton}`, ...(corps ? { "Content-Type": "application/json" } : {}) }, body: corps ? JSON.stringify(corps) : undefined,
  });
  if (r.status === 204 || r.status === 410) return null;   // supprimé (ou déjà supprimé)
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(r.status === 403 ? "Google refuse : reliez la boîte Gmail à nouveau en acceptant la modification de l'agenda" : r.status === 404 ? "Ce rendez-vous n'existe plus dans l'agenda" : `Google : ${j?.error?.message ?? r.status}`);
  return j;
}

// Rendez-vous du calendrier principal Google sur la période (répétitions déjà dépliées par Google), au format de ics.ts
async function agendaGoogle(db: any, c: any, du: Date, au: Date, cal = "primary", agenda = "google") {
  const jeton = await jetonAcces(db, c), res: any[] = [];
  let page = "";
  for (let i = 0; i < 5; i++) {
    const p = new URLSearchParams({ timeMin: du.toISOString(), timeMax: au.toISOString(), singleEvents: "true", orderBy: "startTime", maxResults: "500" });
    if (page) p.set("pageToken", page);
    const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(cal)}/events?${p}`, { headers: { Authorization: `Bearer ${jeton}` }, signal: AbortSignal.timeout(10000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(r.status === 403 ? "Google refuse la lecture de l'agenda : reliez la boîte Gmail à nouveau (page Mails)" : `Google : ${j?.error?.message ?? r.status}`);
    for (const e of j.items ?? []) {
      if (e.status === "cancelled" || !e.start) continue;
      res.push(versEvenement(e, agenda));
    }
    page = j.nextPageToken ?? ""; if (!page) break;
  }
  return res;
}

// Les autres agendas que le compte Google de Lili affiche (partagés par son mari, anniversaires…), lecture seule.
// Identifiant côté studio : « g:<id Google> ». Rien n'est gardé en base.
async function listeGoogle(db: any, c: any) {
  const jeton = await jetonAcces(db, c);
  const r = await fetch("https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=reader&maxResults=100", { headers: { Authorization: `Bearer ${jeton}` }, signal: AbortSignal.timeout(10000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Google : ${j?.error?.message ?? r.status}`);
  return (j.items ?? []).filter((a: any) => !a.primary && !a.deleted).slice(0, 25).map((a: any) => ({
    id: "g:" + a.id, cal: a.id, nom: String(a.summaryOverride || a.summary || "Agenda").slice(0, 80),
    couleur: /^#[0-9a-f]{6}$/i.test(a.backgroundColor ?? "") ? a.backgroundColor : "#5B7DB1", affiche: a.selected !== false,
  }));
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
      l.forEach((e) => evenements.push(e)); etats.push({ id: "google", erreur: null });
    }, (e) => { etats.push({ id: "google", erreur: (e as Error).name === "TimeoutError" ? "Google n'a pas répondu à temps" : (e as Error).message }); });
    // Autres agendas du compte Google (seulement si Lili a accepté de montrer la liste)
    let autres: any[] = [];
    if (google && voitListe(google)) {
      try { autres = await listeGoogle(db, google); } catch (e) { etats.push({ id: "google-liste", erreur: (e as Error).message }); }
    }
    const lecturesAutres = autres.map((a) => agendaGoogle(db, google, du, au, a.cal, a.id).then((l) => {
      l.forEach((e) => evenements.push(e)); etats.push({ id: a.id, erreur: null });
    }, (e) => { etats.push({ id: a.id, erreur: (e as Error).message }); }));
    await Promise.all([lectureGoogle, ...lecturesAutres].concat((agendas || []).map(async (a: any) => {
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
    return json({ evenements, agendas: etats, google: google ? { email: google.email, ecriture: ecriture(google), liste: voitListe(google),
      agendas: autres.map((a) => ({ id: a.id, nom: a.nom, couleur: a.couleur, affiche: a.affiche })) } : null });
  }

  if (["creer", "modifier", "supprimer"].includes(corps.action)) {
    const c = await compteGoogle(db);
    if (!c) return json({ erreur: "Agenda Google pas relié : reliez la boîte Gmail depuis la page Mails" }, 400);
    if (!ecriture(c)) return json({ erreur: "Pour modifier l'agenda depuis le studio, reliez la boîte Gmail à nouveau (une fois) en acceptant la modification de l'agenda", relier: true }, 403);
    const id = String(corps.id ?? "");
    if (corps.action !== "creer" && !/^[A-Za-z0-9_-]{5,1024}$/.test(id)) return json({ erreur: "Rendez-vous inconnu" }, 400);
    try {
      if (corps.action === "supprimer") { await google(db, c, "DELETE", `/${encodeURIComponent(id)}?sendUpdates=${corps.prevenir ? "all" : "none"}`); return json({ ok: true }); }
      const g_ = versGoogle(corps.rdv);
      if (corps.action === "modifier" && corps.rdv?.visio_existe) delete g_.conferenceData;   // lien déjà créé : on le garde
      const envoi = `conferenceDataVersion=1&sendUpdates=${g_.attendees?.length ? "all" : "none"}`;
      const g = corps.action === "creer"
        ? await google(db, c, "POST", `?${envoi}`, g_)
        : await google(db, c, "PATCH", `/${encodeURIComponent(id)}?${envoi}`, g_);
      return json({ evenement: versEvenement(g) });
    } catch (e) { return json({ erreur: (e as Error).message }, 400); }
  }

  return json({ erreur: "Action inconnue" }, 400);
});

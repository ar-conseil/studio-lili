// Tests de la lecture des agendas .ics (supabase/functions/_partage/ics.ts), sans réseau : npm run test:agenda
import { test } from "node:test";
import assert from "node:assert/strict";
import { lireIcs, normaliserLien, murVersUtc } from "../../supabase/functions/_partage/ics.ts";

const cal = (...evts) => ["BEGIN:VCALENDAR", "VERSION:2.0", "X-WR-CALNAME:Perso", ...evts.flatMap((e) => ["BEGIN:VEVENT", ...e, "END:VEVENT"]), "END:VCALENDAR"].join("\r\n");
const fen = (a, b) => [new Date(a), new Date(b)];

test("rendez-vous simple à l'heure de Paris (hiver et été)", () => {
  const t = cal(["UID:a", "DTSTART;TZID=Europe/Paris:20261210T093000", "DTEND;TZID=Europe/Paris:20261210T103000", "SUMMARY:Dentiste", "LOCATION:Lille\\, centre"],
    ["UID:b", "DTSTART;TZID=Europe/Paris:20260710T093000", "DURATION:PT45M", "SUMMARY:Été"]);
  const r = lireIcs(t, ...fen("2026-01-01", "2027-01-01"));
  assert.equal(r.nom, "Perso");
  assert.deepEqual(r.evenements.map((e) => [e.titre, e.debut, e.fin]), [["Été", "2026-07-10T07:30:00.000Z", "2026-07-10T08:15:00.000Z"], ["Dentiste", "2026-12-10T08:30:00.000Z", "2026-12-10T09:30:00.000Z"]]);
  assert.equal(r.evenements[1].lieu, "Lille, centre");
});

test("journée entière sur plusieurs jours et ligne repliée", () => {
  const t = cal(["UID:c", "DTSTART;VALUE=DATE:20261224", "DTEND;VALUE=DATE:20261227", "SUMMARY:Noël en fam", " ille"]);
  const r = lireIcs(t, ...fen("2026-12-25T00:00:00Z", "2026-12-26T00:00:00Z")).evenements;
  assert.equal(r.length, 1);
  assert.deepEqual([r[0].debut, r[0].fin, r[0].journee, r[0].titre], ["2026-12-24", "2026-12-27", true, "Noël en famille"]);
});

test("répétition hebdomadaire, heure gardée au changement d'heure, date retirée et occurrence déplacée", () => {
  const t = cal(["UID:yoga", "DTSTART;TZID=Europe/Paris:20261019T180000", "DTEND;TZID=Europe/Paris:20261019T190000", "RRULE:FREQ=WEEKLY;BYDAY=MO", "EXDATE;TZID=Europe/Paris:20261102T180000", "SUMMARY:Yoga"],
    ["UID:yoga", "RECURRENCE-ID;TZID=Europe/Paris:20261109T180000", "DTSTART;TZID=Europe/Paris:20261110T200000", "DTEND;TZID=Europe/Paris:20261110T210000", "SUMMARY:Yoga (déplacé)"]);
  const r = lireIcs(t, ...fen("2026-10-19", "2026-11-17")).evenements.map((e) => [e.titre, e.debut]);
  assert.deepEqual(r, [["Yoga", "2026-10-19T16:00:00.000Z"], ["Yoga", "2026-10-26T17:00:00.000Z"], ["Yoga (déplacé)", "2026-11-10T19:00:00.000Z"], ["Yoga", "2026-11-16T17:00:00.000Z"]]);
});

test("COUNT, UNTIL, mensuel par rang et anniversaire annuel", () => {
  const t = cal(["UID:d", "DTSTART:20261201T080000Z", "DURATION:PT1H", "RRULE:FREQ=DAILY;COUNT=3", "SUMMARY:Trois jours"],
    ["UID:e", "DTSTART;TZID=Europe/Paris:20260105T090000", "RRULE:FREQ=MONTHLY;BYDAY=1MO;UNTIL=20261231T235959Z", "SUMMARY:Premier lundi"],
    ["UID:f", "DTSTART;VALUE=DATE:19900312", "RRULE:FREQ=YEARLY", "SUMMARY:Anniversaire"],
    ["UID:g", "DTSTART;TZID=Europe/Paris:20260130T090000", "RRULE:FREQ=MONTHLY;BYDAY=-1FR", "SUMMARY:Dernier vendredi"]);
  const r = lireIcs(t, ...fen("2026-12-01", "2027-04-01")).evenements;
  assert.equal(r.filter((e) => e.titre === "Trois jours").length, 3);
  assert.deepEqual(r.filter((e) => e.titre === "Premier lundi").map((e) => e.debut), ["2026-12-07T08:00:00.000Z"]);
  assert.deepEqual(r.filter((e) => e.titre === "Anniversaire").map((e) => e.debut), ["2027-03-12"]);
  assert.deepEqual(r.filter((e) => e.titre === "Dernier vendredi").map((e) => e.debut.slice(0, 10)), ["2026-12-25", "2027-01-29", "2027-02-26", "2027-03-26"]);
});

test("annulé ignoré, alarme ignorée, fuseau inconnu = Paris", () => {
  const t = cal(["UID:h", "DTSTART;TZID=Europe/Paris:20261211T100000", "STATUS:CANCELLED", "SUMMARY:Annulé"],
    ["UID:i", "DTSTART;TZID=Romance Standard Time:20261211T100000", "DTEND;TZID=Romance Standard Time:20261211T110000", "SUMMARY:Windows", "BEGIN:VALARM", "TRIGGER:-PT15M", "SUMMARY:Alarme", "END:VALARM"]);
  const r = lireIcs(t, ...fen("2026-12-11", "2026-12-12")).evenements;
  assert.deepEqual(r.map((e) => [e.titre, e.debut]), [["Windows", "2026-12-11T09:00:00.000Z"]]);
});

test("heure murale vers UTC", () => {
  assert.equal(new Date(murVersUtc(Date.UTC(2026, 2, 29, 12), "Europe/Paris")).toISOString(), "2026-03-29T10:00:00.000Z");
});

test("liens acceptés et refusés", () => {
  assert.equal(normaliserLien("webcal://p42-caldav.icloud.com/published/2/abc")?.href, "https://p42-caldav.icloud.com/published/2/abc");
  assert.equal(normaliserLien("https://calendar.google.com/calendar/ical/x/basic.ics")?.hostname, "calendar.google.com");
  assert.equal(normaliserLien("https://exemple.fr/a.ics"), null);
  assert.equal(normaliserLien("http://p42-caldav.icloud.com/x"), null);
  assert.equal(normaliserLien("https://icloud.com.pirate.fr/x"), null);
});

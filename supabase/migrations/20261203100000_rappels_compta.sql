-- Rappels URSSAF et TVA (03/12/2026, demande de Lili) : 7 jours puis 1 jour avant chaque date limite, Lili reçoit
-- une notification (cloche, appareil, e-mail groupé par « notifier ») avec le montant estimé. Rien n'est envoyé à
-- l'URSSAF ni aux impôts : ce sont des rappels.
--  · URSSAF : déclaration mensuelle, avant le dernier jour du mois, sur le chiffre encaissé HT du mois précédent.
--  · TVA : dates réglables dans reglages.compta.echeances_tva = [{mois, jour, libelle, annuelle}] ; par défaut, selon
--    Antonin (03/12/2026) : mai et décembre (semestre), février (validation de l'année).
-- Le journal porte ces rappels sans espace (espace_id nul) : seule une propriétaire avec code les lit (politique
-- « proprietaire » existante ; la politique « partage » exige un espace).

-- Actualités (liens repérés par Lili) : une veille sans client. espace_id nul = lien général, que seule une
-- propriétaire lit (peut_lire(nul, …) est faux pour tout autre rôle).
alter table public.veille alter column espace_id drop not null;

create or replace function public.rappels_compta(p_jour date default (now() at time zone 'Europe/Paris')::date)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  c jsonb := coalesce((select valeur from public.reglages where cle = 'compta'), '{}'::jsonb);
  taux numeric := coalesce((c ->> 'taux_cotisations')::numeric, 25.6) + coalesce((c ->> 'taux_cfp')::numeric, 0.2)
    + case when coalesce((c ->> 'versement_liberatoire')::boolean, false) then coalesce((c ->> 'taux_vl')::numeric, 2.2) else 0 end;
  regles jsonb := coalesce(c -> 'echeances_tva', '[{"mois":5,"jour":15,"libelle":"TVA du semestre"},{"mois":12,"jour":15,"libelle":"TVA du semestre"},{"mois":2,"jour":15,"libelle":"TVA : validation de l''année","annuelle":true}]'::jsonb);
  lili uuid; n integer := 0; ech date; ecart integer; debut date; ht numeric; tva numeric; dedu numeric; r jsonb; texte text; cle text; jid bigint;
  mois_fr text[] := array['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
begin
  -- Depuis le navigateur : Lili seule, avec son code. Depuis pg_cron (personne de connecté) : autorisé.
  if auth.uid() is not null and not public.est_proprietaire() then raise exception 'non autorisé'; end if;
  select id into lili from public.personnes where role = 'proprietaire' order by cree_le limit 1;
  if lili is null then return 0; end if;

  -- URSSAF : échéance = dernier jour du mois en cours (pour le mois précédent)
  ech := (date_trunc('month', p_jour) + interval '1 month - 1 day')::date;
  ecart := ech - p_jour;
  if ecart in (7, 1) then
    debut := (date_trunc('month', p_jour) - interval '1 month')::date;
    select coalesce(sum(total_ht), 0) into ht from public.factures
      where payee_le is not null and payee_le::date >= debut and payee_le::date < date_trunc('month', p_jour)::date and statut <> 'annulee';
    texte := format('Déclaration URSSAF de %s avant le %s : %s € encaissés, environ %s € de cotisations',
      mois_fr[extract(month from debut)::int], to_char(ech, 'DD/MM'), replace(to_char(ht, 'FM9999990.00'), '.', ','), replace(to_char(round(ht * taux / 100, 2), 'FM9999990.00'), '.', ','));
    cle := 'urssaf-' || to_char(ech, 'YYYY-MM-DD') || '-j' || ecart;
    if not exists (select 1 from public.journal where action = 'compta.rappel' and details ->> 'cle' = cle) then
      insert into public.journal (espace_id, acteur_id, action, objet_type, details, visibilite)
        values (null, null, 'compta.rappel', 'compta', jsonb_build_object('cle', cle, 'texte', texte, 'echeance', ech, 'montant', round(ht * taux / 100, 2), 'mois', to_char(debut, 'YYYY-MM')), 'interne')
        returning id into jid;
      insert into public.notifications (personne_id, journal_id) values (lili, jid);
      n := n + 1;
    end if;
  end if;

  -- TVA : prochaine date de chaque règle
  for r in select * from jsonb_array_elements(regles) loop
    begin
      ech := make_date(extract(year from p_jour)::int, (r ->> 'mois')::int, least(coalesce((r ->> 'jour')::int, 15), 28));
    exception when others then continue;
    end;
    if ech < p_jour then ech := (ech + interval '1 year')::date; end if;
    ecart := ech - p_jour;
    if ecart not in (7, 1) then continue; end if;
    if coalesce((r ->> 'annuelle')::boolean, false) then
      debut := make_date(extract(year from ech)::int - 1, 1, 1);
      select coalesce(sum(total_tva), 0) into tva from public.factures
        where payee_le is not null and payee_le::date >= debut and payee_le::date < make_date(extract(year from ech)::int, 1, 1) and statut <> 'annulee';
      texte := format('%s avant le %s : %s € de TVA collectée en %s', coalesce(r ->> 'libelle', 'TVA'), to_char(ech, 'DD/MM'), replace(to_char(tva, 'FM9999990.00'), '.', ','), extract(year from debut));
    else
      -- Six mois encaissés avant le mois de l'échéance, moins la TVA déductible notée pour ces mois
      debut := (date_trunc('month', ech) - interval '6 months')::date;
      select coalesce(sum(total_tva), 0) into tva from public.factures
        where payee_le is not null and payee_le::date >= debut and payee_le::date < date_trunc('month', ech)::date and statut <> 'annulee';
      select coalesce(sum(value::numeric), 0) into dedu from jsonb_each_text(coalesce(c -> 'deductible', '{}'::jsonb))
        where key >= to_char(debut, 'YYYY-MM') and key < to_char(ech, 'YYYY-MM') and value ~ '^[0-9.]+$';
      tva := greatest(0, tva - dedu);
      texte := format('%s avant le %s : environ %s € à reverser', coalesce(r ->> 'libelle', 'TVA'), to_char(ech, 'DD/MM'), replace(to_char(tva, 'FM9999990.00'), '.', ','));
    end if;
    cle := 'tva-' || to_char(ech, 'YYYY-MM-DD') || '-j' || ecart;
    if not exists (select 1 from public.journal where action = 'compta.rappel' and details ->> 'cle' = cle) then
      insert into public.journal (espace_id, acteur_id, action, objet_type, details, visibilite)
        values (null, null, 'compta.rappel', 'compta', jsonb_build_object('cle', cle, 'texte', texte, 'echeance', ech, 'montant', tva), 'interne')
        returning id into jid;
      insert into public.notifications (personne_id, journal_id) values (lili, jid);
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke all on function public.rappels_compta(date) from public, anon;
grant execute on function public.rappels_compta(date) to authenticated, service_role;

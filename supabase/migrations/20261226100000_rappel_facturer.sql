-- Rappel de fin de mois « factures à faire dans Tiime » (10/12/2026, demande d'Antonin).
-- Lili crée ses factures dans Tiime (plateforme agréée de facturation électronique) ; le studio les reçoit par Notion.
-- Deux jours avant la fin du mois, puis le dernier jour : notification et e-mail (notifier) avec les clientes actives au
-- forfait qui n'ont pas encore de facture pour ce mois. Le reste de rappels_compta() est inchangé.
create or replace function public.rappels_compta(p_jour date default (now() at time zone 'Europe/Paris')::date)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  c jsonb := coalesce((select valeur from public.reglages where cle = 'compta'), '{}'::jsonb);
  taux numeric := coalesce((c ->> 'taux_cotisations')::numeric, 25.6) + coalesce((c ->> 'taux_cfp')::numeric, 0.2)
    + case when coalesce((c ->> 'versement_liberatoire')::boolean, false) then coalesce((c ->> 'taux_vl')::numeric, 2.2) else 0 end;
  lili uuid; n integer := 0; ech date; ecart integer; debut date; ht numeric; texte text; cle text; jid bigint; e record; an int;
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

  -- Factures du mois à faire dans Tiime (10/12/2026, demande d'Antonin : Lili facture sur Tiime, le studio rappelle) :
  -- 2 jours avant la fin du mois et le dernier jour, les clientes actives au forfait qui n'ont pas encore de facture
  -- pour ce mois (période du mois, venue de Notion ou du studio).
  ech := (date_trunc('month', p_jour) + interval '1 month - 1 day')::date;
  ecart := ech - p_jour;
  if ecart in (2, 0) then
    debut := date_trunc('month', p_jour)::date;
    select string_agg(e2.nom || ' (' || replace(to_char(p.forfait_mensuel_ht, 'FM999990.00'), '.', ',') || ' € HT)', ', ' order by e2.ordre nulls last, e2.nom), count(*), sum(p.forfait_mensuel_ht)
      into texte, an, ht
      from public.espaces e2 join public.espaces_prive p on p.espace_id = e2.id
      where e2.statut = 'actif' and coalesce(p.forfait_mensuel_ht, 0) > 0
        and not exists (select 1 from public.factures f where f.espace_id = e2.id and f.statut <> 'annulee'
          and lower(split_part(coalesce(f.periode, ''), ' ', 1)) = mois_fr[extract(month from debut)::int]
          and coalesce(f.date_facture, f.cree_le::date) >= debut - 15);
    if coalesce(an, 0) > 0 then
      texte := format('Factures de %s à faire dans Tiime : %s', mois_fr[extract(month from debut)::int], texte);
      cle := 'facturer-' || to_char(ech, 'YYYY-MM-DD') || '-j' || ecart;
      if not exists (select 1 from public.journal where action = 'compta.rappel' and details ->> 'cle' = cle) then
        insert into public.journal (espace_id, acteur_id, action, objet_type, details, visibilite)
          values (null, null, 'compta.rappel', 'compta', jsonb_build_object('cle', cle, 'texte', texte, 'echeance', ech, 'montant', ht, 'mois', to_char(debut, 'YYYY-MM')), 'interne')
          returning id into jid;
        insert into public.notifications (personne_id, journal_id) values (lili, jid);
        n := n + 1;
      end if;
    end if;
  end if;

  -- TVA (acomptes, CA12, CA3) et CFE de cette année et de la suivante
  foreach an in array array[extract(year from p_jour)::int, extract(year from p_jour)::int + 1] loop
    for e in select * from public.echeances_fiscales(c, an) loop
      ecart := e.echeance - p_jour;
      if ecart not in (7, 1) then continue; end if;
      texte := e.libelle || ' avant le ' || to_char(e.echeance, 'DD/MM')
        || case when e.montant is null then ' : montant sur votre avis (impots.gouv.fr)'
                else ' : environ ' || replace(to_char(e.montant, 'FM9999990.00'), '.', ',') || ' € à payer' end;
      cle := case when e.cle like '%-cfe' then 'cfe-' else 'tva-' end || to_char(e.echeance, 'YYYY-MM-DD') || '-j' || ecart;
      if not exists (select 1 from public.journal where action = 'compta.rappel' and details ->> 'cle' = cle) then
        insert into public.journal (espace_id, acteur_id, action, objet_type, details, visibilite)
          values (null, null, 'compta.rappel', 'compta', jsonb_build_object('cle', cle, 'texte', texte, 'echeance', e.echeance, 'montant', e.montant), 'interne')
          returning id into jid;
        insert into public.notifications (personne_id, journal_id) values (lili, jid);
        n := n + 1;
      end if;
    end loop;
  end loop;
  return n;
end $$;
revoke all on function public.rappels_compta(date) from public, anon;
grant execute on function public.rappels_compta(date) to authenticated, service_role;

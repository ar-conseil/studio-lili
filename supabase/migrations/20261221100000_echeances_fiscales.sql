-- Calendrier fiscal de Lili (10/12/2026, d'après ses avis des impôts) : TVA et CFE, rappel 7 jours puis 1 jour avant.
-- Le calendrier du 03/12/2026 (TVA « du semestre » en mai et décembre, « validation de l'année » en février) était faux.
--  · Régime réel simplifié jusqu'en 2026 : acompte de juillet = 55 % de la TVA due l'année d'avant, acompte de
--    décembre = 40 % (pas d'acompte si cette TVA est sous 1 000 €), déclaration annuelle CA12 début mai = TVA de
--    l'année moins les deux acomptes.
--  · Le régime simplifié est supprimé au 1er janvier 2027 : dernière CA12 (année 2026) le 4 mai 2027, puis une CA3 par
--    trimestre (janvier, avril, juillet, octobre), sans acompte.
--  · CFE : chaque 15 décembre.
-- Réglages dans reglages.compta.fiscal = {jour_tva, jour_ca12, passage_trimestriel, jour_cfe, cfe, montants {cle: €},
-- tva_due {année: €}} : un montant noté par Lili (celui demandé par les impôts) l'emporte sur l'estimation.
-- TVA d'un mois estimée : chiffre HT noté par Lili (ca_saisi) à 20 % s'il existe, sinon la TVA des factures payées.
-- Mêmes règles que echeancesAnnee() dans assets/vues/compta.js.

create or replace function public.compta_tva(c jsonb, p_de date, p_a date)
returns numeric language plpgsql stable set search_path = '' as $$
declare m date := date_trunc('month', p_de)::date; t numeric := 0; v numeric; cle text;
begin
  while m < p_a loop
    cle := to_char(m, 'YYYY-MM');
    if coalesce(c -> 'ca_saisi' ->> cle, '') ~ '^[0-9]+(\.[0-9]+)?$' then v := (c -> 'ca_saisi' ->> cle)::numeric * 0.2;
    else select coalesce(sum(total_tva), 0) into v from public.factures
      where payee_le is not null and payee_le::date >= m and payee_le::date < (m + interval '1 month')::date and statut <> 'annulee';
    end if;
    if coalesce(c -> 'deductible' ->> cle, '') ~ '^[0-9]+(\.[0-9]+)?$' then v := v - (c -> 'deductible' ->> cle)::numeric; end if;
    t := t + v; m := (m + interval '1 month')::date;
  end loop;
  return round(greatest(0, t), 2);
end $$;

create or replace function public.montant_fiscal_note(f jsonb, p_cle text)
returns numeric language sql immutable set search_path = '' as $$
  select case when coalesce(f -> 'montants' ->> p_cle, '') ~ '^[0-9]+(\.[0-9]+)?$' then (f -> 'montants' ->> p_cle)::numeric end
$$;

-- TVA due pour une année : notée par Lili (ligne de sa CA12), sinon estimée
create or replace function public.tva_due_annee(c jsonb, p_annee int)
returns numeric language plpgsql stable set search_path = '' as $$
begin
  if coalesce(c -> 'fiscal' -> 'tva_due' ->> p_annee::text, '') ~ '^[0-9]+(\.[0-9]+)?$' then return (c -> 'fiscal' -> 'tva_due' ->> p_annee::text)::numeric; end if;
  return public.compta_tva(c, make_date(p_annee, 1, 1), make_date(p_annee + 1, 1, 1));
end $$;

create or replace function public.echeances_fiscales(c jsonb, p_annee int)
returns table (cle text, echeance date, libelle text, montant numeric)
language plpgsql stable set search_path = '' as $$
declare
  f jsonb := coalesce(c -> 'fiscal', '{}'::jsonb);
  jt int := least(28, greatest(1, coalesce((f ->> 'jour_tva')::int, 15)));
  passage int := coalesce((f ->> 'passage_trimestriel')::int, 2027);
  mois_fr text[] := array['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
  base numeric; note numeric; paye numeric; m int; de date; t int;
begin
  -- Solde de l'année d'avant (CA12)
  if p_annee - 1 < passage then
    paye := 0;
    foreach m in array array[7, 12] loop
      note := public.montant_fiscal_note(f, (p_annee - 1) || '-' || lpad(m::text, 2, '0') || '-acompte');
      base := public.tva_due_annee(c, p_annee - 2);
      if note is not null then paye := paye + note;
      elsif base > 1000 then paye := paye + round(base * case when m = 7 then 0.55 else 0.40 end, 2); end if;
    end loop;
    cle := (p_annee - 1) || '-ca12';
    note := public.montant_fiscal_note(f, cle);
    echeance := make_date(p_annee, 5, least(28, coalesce((f ->> 'jour_ca12')::int, 4)));
    libelle := 'TVA : déclaration annuelle ' || (p_annee - 1) || ' (CA12)';
    montant := coalesce(note, greatest(0, public.tva_due_annee(c, p_annee - 1) - paye));
    return next;
  end if;
  if p_annee < passage then
    base := public.tva_due_annee(c, p_annee - 1);
    foreach m in array array[7, 12] loop
      cle := p_annee || '-' || lpad(m::text, 2, '0') || '-acompte';
      note := public.montant_fiscal_note(f, cle);
      if note is null and base <= 1000 then continue; end if;
      echeance := make_date(p_annee, m, jt);
      libelle := 'TVA : acompte de ' || mois_fr[m];
      montant := coalesce(note, round(base * case when m = 7 then 0.55 else 0.40 end, 2));
      return next;
    end loop;
  else
    foreach m in array array[1, 4, 7, 10] loop
      de := (make_date(p_annee, m, 1) - interval '3 months')::date;
      if extract(year from de)::int < passage then continue; end if;
      t := (extract(month from de)::int - 1) / 3 + 1;
      cle := p_annee || '-' || lpad(m::text, 2, '0') || '-ca3';
      note := public.montant_fiscal_note(f, cle);
      echeance := make_date(p_annee, m, jt);
      libelle := 'TVA du ' || case when t = 1 then '1er' else t || 'e' end || ' trimestre ' || extract(year from de) || ' (CA3)';
      montant := coalesce(note, public.compta_tva(c, de, make_date(p_annee, m, 1)));
      return next;
    end loop;
  end if;
  cle := p_annee || '-cfe';
  echeance := make_date(p_annee, 12, least(28, greatest(1, coalesce((f ->> 'jour_cfe')::int, 15))));
  libelle := 'CFE ' || p_annee;
  montant := coalesce(public.montant_fiscal_note(f, cle), nullif(coalesce((f ->> 'cfe')::numeric, 0), 0));
  return next;
end $$;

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
revoke all on function public.compta_tva(jsonb, date, date) from public, anon, authenticated;
revoke all on function public.montant_fiscal_note(jsonb, text) from public, anon, authenticated;
revoke all on function public.tva_due_annee(jsonb, int) from public, anon, authenticated;
revoke all on function public.echeances_fiscales(jsonb, int) from public, anon, authenticated;

-- Relance de la remontée de l'historique des statistiques (05/12/2026, demande d'Antonin : « le plus loin possible »).
-- Jusqu'ici, un refus passager de Meta (limite d'appels) comptait comme un jour sans chiffre ; après 21 refus, la
-- remontée s'arrêtait pour de bon, alors que Meta garde 2 ans de chiffres. La fonction « statistiques » réessaie
-- désormais à l'heure suivante. Ici, on relance chaque compte depuis son plus ancien jour vraiment relevé (les jours
-- « vides » sautés à tort seront relus), sans toucher aux publications déjà remontées.
update public.meta_comptes c
set rattrapage_vides = 0,
    rattrapage_fini = false,
    rattrapage_jour = (select min(s.jour) from public.stats_jours s
                       where s.compte_id = c.id and (s.valeurs ->> 'reach' is not null or s.valeurs ->> 'views' is not null));

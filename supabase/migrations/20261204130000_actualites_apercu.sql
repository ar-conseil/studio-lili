-- Actualités (04/12/2026, plan des besoins de Lili, point 6) : titre et résumé de la page gardés avec le lien,
-- lus par la fonction « apercu-lien » au moment où Lili garde le lien (ou le partage depuis son téléphone).
alter table public.veille add column if not exists titre text, add column if not exists resume text;

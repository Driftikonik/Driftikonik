-- =====================================================================
--  Präsidenten-Simulator · Admin-Konto eintragen
--  Erst ausführen, wenn Teil 1, 2 und 3 aus supabase/handy/ gelaufen sind.
--
--  Vorher in Supabase: Authentication → Users → „Add user“
--  → deine E-Mail + ein starkes Passwort, „Auto Confirm User“ anhaken.
--
--  Dieser Befehl macht das EINZIGE Konto mit E-Mail (nicht anonym) zum Admin.
--  Spieler sind anonym und werden nie Admin. Gibt es mehr als ein Konto mit
--  E-Mail, passiert nichts – dann im Block „ADMIN-KONTO“ (Teil 1) die E-Mail
--  eintragen und Teil 1 noch einmal ausführen.
--  Mehrfach ausführbar. Die Antwort steht unten in der Spalte „ergebnis“.
-- =====================================================================
with kandidat as (
  select id, email from auth.users where coalesce(is_anonymous, false) = false
), genau_eins as (
  select id, email from kandidat where (select count(*) from kandidat) = 1
), neu as (
  insert into public.admins (user_id) select id from genau_eins on conflict do nothing returning user_id
)
select case (select count(*) from kandidat)
         when 1 then 'Fertig: Admin ist jetzt ' || (select email from genau_eins)
         when 0 then 'Noch kein Konto: zuerst Authentication → Users → Add user'
         else 'Mehr als ein Konto mit E-Mail – bitte E-Mail im Block ADMIN-KONTO (Teil 1) eintragen'
       end as ergebnis;

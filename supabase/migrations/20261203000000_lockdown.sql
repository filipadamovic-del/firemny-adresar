-- Uzamknutie databázy proti hromadnému sťahovaniu.
--
-- Web číta dáta výhradne na serveri (Next.js server components) cez vlastnú
-- DB rolu. Verejné Supabase API (PostgREST s anon kľúčom) nesmie vidieť nič –
-- inak by si ktokoľvek s anon kľúčom stiahol celú tabuľku jedným dopytom.

-- 1) Zrušiť verejné čítacie politiky z init migrácie
drop policy if exists read_all    on districts;
drop policy if exists read_all    on categories;
drop policy if exists read_active on subjects;
drop policy if exists read_all    on subject_categories;
drop policy if exists read_all    on locations;

-- 2) Odobrať práva rolám, ktoré používa Supabase Data API.
--    RLS ostáva zapnuté a bez politík = deny all aj keby niekto práva vrátil.
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on all tables    in schema public from %I', r);
      execute format('revoke all on all sequences in schema public from %I', r);
      execute format('revoke all on all functions in schema public from %I', r);
      execute format('alter default privileges in schema public revoke all on tables    from %I', r);
      execute format('alter default privileges in schema public revoke all on sequences from %I', r);
      execute format('alter default privileges in schema public revoke all on functions from %I', r);
    end if;
  end loop;
end $$;

revoke select on category_district_counts from public;

-- 3) Rola pre web s minimálnymi právami (iba čítanie + vkladanie žiadostí).
--    Prihlasovacieho používateľa vytvoríš ručne, heslo nepatrí do gitu:
--      create user adresar_web_app password '…' in role adresar_web;
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'adresar_web') then
    create role adresar_web nologin;
  end if;
end $$;

grant usage on schema public to adresar_web;
grant select on districts, categories, subjects, subject_categories, locations,
               subject_sources, category_district_counts to adresar_web;
grant insert on change_requests to adresar_web;
grant usage on sequence change_requests_id_seq to adresar_web;

-- Web rola obchádza RLS iba cez tieto politiky (pre ostatné roly stále deny all)
create policy web_read on districts          for select to adresar_web using (true);
create policy web_read on categories         for select to adresar_web using (true);
create policy web_read on subjects           for select to adresar_web using (is_active);
create policy web_read on subject_categories for select to adresar_web using (true);
create policy web_read on locations          for select to adresar_web using (true);
create policy web_read on subject_sources    for select to adresar_web using (true);
create policy web_insert on change_requests  for insert to adresar_web with check (status = 'new');

-- Časový limit nastav na prihlasovacieho používateľa (nastavenia roly sa nededia):
--   alter role adresar_web_app set statement_timeout = '5s';

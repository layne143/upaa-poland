-- Apply once using the Supabase SQL editor as the project owner.
-- UPAA-specific names avoid altering another application's tables or auth triggers.
begin;

create table public.upaa_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create table public.upaa_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 120),
  phone text not null default '',
  city text not null default '',
  college text not null default '',
  graduation_year integer,
  photo_path text,
  directory_consent boolean not null default false,
  share_phone boolean not null default false,
  privacy_accepted_at timestamptz,
  status text not null default 'draft' check (status in ('draft', 'pending', 'approved', 'rejected')),
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  review_note text not null default '' check (char_length(review_note) <= 1000),
  updated_at timestamptz not null default now()
);

create index upaa_profiles_review_idx on public.upaa_profiles (submitted_at, id) where status <> 'draft';
create index upaa_profiles_directory_idx on public.upaa_profiles (full_name, id) where status = 'approved' and directory_consent;

alter table public.upaa_admins enable row level security;
alter table public.upaa_profiles enable row level security;
revoke all on public.upaa_admins, public.upaa_profiles from anon, authenticated;
grant select on public.upaa_admins, public.upaa_profiles to authenticated;

create function public.upaa_is_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.upaa_admins where user_id = auth.uid());
$$;

create policy upaa_admin_self_read on public.upaa_admins
for select to authenticated using (user_id = (select auth.uid()));

create policy upaa_profile_private_read on public.upaa_profiles
for select to authenticated using (id = (select auth.uid()) or (select public.upaa_is_admin()));

create function public.upaa_ensure_profile()
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid := auth.uid();
  v_name text;
begin
  if v_id is null then raise exception 'Please log in first.'; end if;
  select left(trim(raw_user_meta_data->>'full_name'), 120) into v_name
  from auth.users where id = v_id and email_confirmed_at is not null;
  if not found then raise exception 'Verify your email before applying.'; end if;
  if v_name is null or char_length(v_name) < 2 then v_name := 'UP alum'; end if;
  insert into public.upaa_profiles (id, full_name) values (v_id, v_name)
  on conflict (id) do nothing;
end;
$$;

create function public.upaa_save_application(
  p_full_name text, p_phone text, p_city text, p_college text,
  p_graduation_year integer, p_photo_path text, p_directory_consent boolean,
  p_share_phone boolean, p_privacy_accepted boolean
)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid := auth.uid();
  v_status text;
begin
  perform public.upaa_ensure_profile();
  if p_full_name is null or char_length(trim(p_full_name)) not between 2 and 120 then
    raise exception 'Enter your full name (2-120 characters).';
  end if;
  if p_phone is null or trim(p_phone) !~ '^\+?[0-9 ()-]{7,25}$'
    or char_length(regexp_replace(p_phone, '[^0-9]', '', 'g')) not between 7 and 15 then
    raise exception 'Enter a valid contact number, including your country code.';
  end if;
  if p_city is null or char_length(trim(p_city)) not between 1 and 100 then
    raise exception 'Enter your city in Poland (up to 100 characters).';
  end if;
  if p_college is null or char_length(trim(p_college)) not between 1 and 150 then
    raise exception 'Enter your UP campus and college (up to 150 characters).';
  end if;
  if p_graduation_year is null or p_graduation_year not between 1908 and extract(year from now())::integer then
    raise exception 'Enter a valid graduation year.';
  end if;
  if p_privacy_accepted is distinct from true then raise exception 'Accept the privacy notice before submitting.'; end if;
  if p_directory_consent is null or p_share_phone is null then raise exception 'Specify your directory-sharing preferences.'; end if;
  if p_photo_path is not null and (
    split_part(p_photo_path, '/', 1) <> v_id::text
    or not exists (select 1 from storage.objects where bucket_id = 'upaa-member-photos' and name = p_photo_path)
  ) then raise exception 'The selected photo does not belong to your account.'; end if;

  select status into v_status from public.upaa_profiles where id = v_id for update;
  if v_status in ('draft', 'rejected') then v_status := 'pending'; end if;
  update public.upaa_profiles set
    full_name = trim(p_full_name), phone = trim(p_phone), city = trim(p_city),
    college = trim(p_college), graduation_year = p_graduation_year,
    photo_path = p_photo_path, directory_consent = p_directory_consent,
    share_phone = p_share_phone,
    privacy_accepted_at = coalesce(privacy_accepted_at, now()),
    submitted_at = case when status in ('draft', 'rejected') then now() else submitted_at end,
    reviewed_at = case when status = 'rejected' then null else reviewed_at end,
    reviewed_by = case when status = 'rejected' then null else reviewed_by end,
    review_note = case when status = 'rejected' then '' else review_note end,
    status = v_status, updated_at = now()
  where id = v_id;
  return v_status;
end;
$$;

create function public.upaa_review_application(p_member_id uuid, p_status text, p_note text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.upaa_is_admin() then raise exception 'Administrator access required.'; end if;
  if p_status is null or p_status not in ('approved', 'rejected') then raise exception 'Choose approve or decline.'; end if;
  if p_note is null or char_length(p_note) > 1000 then raise exception 'Administrator notes must be 1000 characters or fewer.'; end if;
  if p_status = 'rejected' and char_length(trim(p_note)) = 0 then raise exception 'Explain the decision to the applicant.'; end if;
  update public.upaa_profiles set status = p_status, review_note = trim(p_note),
    reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
  where id = p_member_id and status <> 'draft';
  if not found then raise exception 'Submitted application not found.'; end if;
end;
$$;

create function public.upaa_member_directory(p_limit integer default 24, p_offset integer default 0)
returns table (id uuid, full_name text, city text, college text, graduation_year integer, photo_path text, phone text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.upaa_profiles p where p.id = auth.uid() and p.status = 'approved') then
    raise exception 'Only approved members can access the directory.';
  end if;
  if p_limit is null or p_limit not between 1 and 100 or p_offset is null or p_offset < 0 then
    raise exception 'Invalid directory page.';
  end if;
  return query select p.id, p.full_name, p.city, p.college, p.graduation_year, p.photo_path,
    case when p.share_phone then p.phone else null::text end
  from public.upaa_profiles p where p.status = 'approved' and p.directory_consent
  order by p.full_name, p.id limit p_limit offset p_offset;
end;
$$;

create function public.upaa_can_view_photo(p_name text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null and (
    split_part(p_name, '/', 1) = auth.uid()::text
    or public.upaa_is_admin()
    or (
      exists (select 1 from public.upaa_profiles p where p.id = auth.uid() and p.status = 'approved')
      and exists (select 1 from public.upaa_profiles p where p.photo_path = p_name and p.status = 'approved' and p.directory_consent)
    )
  );
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('upaa-member-photos', 'upaa-member-photos', false, 2097152, array['image/jpeg', 'image/png', 'image/webp']);

create policy upaa_photo_read on storage.objects for select to authenticated
using (bucket_id = 'upaa-member-photos' and public.upaa_can_view_photo(name));

create policy upaa_photo_upload on storage.objects for insert to authenticated
with check (bucket_id = 'upaa-member-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy upaa_photo_delete on storage.objects for delete to authenticated
using (bucket_id = 'upaa-member-photos' and (
  (storage.foldername(name))[1] = (select auth.uid())::text or (select public.upaa_is_admin())
));

-- Restrictive boundaries also protect this bucket from unrelated permissive policies.
create policy upaa_photo_anon_boundary on storage.objects as restrictive for all to anon
using (bucket_id <> 'upaa-member-photos') with check (bucket_id <> 'upaa-member-photos');
create policy upaa_photo_read_boundary on storage.objects as restrictive for select to authenticated
using (bucket_id <> 'upaa-member-photos' or public.upaa_can_view_photo(name));
create policy upaa_photo_insert_boundary on storage.objects as restrictive for insert to authenticated
with check (bucket_id <> 'upaa-member-photos' or (storage.foldername(name))[1] = (select auth.uid())::text);
create policy upaa_photo_update_boundary on storage.objects as restrictive for update to authenticated
using (bucket_id <> 'upaa-member-photos') with check (bucket_id <> 'upaa-member-photos');
create policy upaa_photo_delete_boundary on storage.objects as restrictive for delete to authenticated
using (bucket_id <> 'upaa-member-photos' or (
  (storage.foldername(name))[1] = (select auth.uid())::text or (select public.upaa_is_admin())
));

revoke all on function public.upaa_is_admin() from public, anon, authenticated;
revoke all on function public.upaa_ensure_profile() from public, anon, authenticated;
revoke all on function public.upaa_save_application(text,text,text,text,integer,text,boolean,boolean,boolean) from public, anon, authenticated;
revoke all on function public.upaa_review_application(uuid,text,text) from public, anon, authenticated;
revoke all on function public.upaa_member_directory(integer,integer) from public, anon, authenticated;
revoke all on function public.upaa_can_view_photo(text) from public, anon, authenticated;
grant execute on function public.upaa_is_admin() to authenticated;
grant execute on function public.upaa_ensure_profile() to authenticated;
grant execute on function public.upaa_save_application(text,text,text,text,integer,text,boolean,boolean,boolean) to authenticated;
grant execute on function public.upaa_review_application(uuid,text,text) to authenticated;
grant execute on function public.upaa_member_directory(integer,integer) to authenticated;
grant execute on function public.upaa_can_view_photo(text) to authenticated;

commit;

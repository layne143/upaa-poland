import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const admin = '00000000-0000-4000-8000-000000000001';
const alice = '00000000-0000-4000-8000-000000000002';
const bob = '00000000-0000-4000-8000-000000000003';
const unverified = '00000000-0000-4000-8000-000000000004';

test('real PostgreSQL policies enforce approval, directory consent, phone privacy, and private photo access', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema auth;
      create schema storage;
      create table auth.users (id uuid primary key, raw_user_meta_data jsonb, email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      grant usage on schema public, auth, storage to anon, authenticated;
      grant execute on function auth.uid() to anon, authenticated;
      create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
      create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
      alter table storage.objects enable row level security;
      grant select, insert, update, delete on storage.objects to anon, authenticated;
      create function storage.foldername(text) returns text[] language sql immutable as $$
        select (string_to_array($1, '/'))[1:array_length(string_to_array($1, '/'), 1)-1]
      $$;
      create policy unrelated_broad_policy on storage.objects for all to anon, authenticated using (true) with check (true);
      insert into auth.users values
        ('${admin}', '{"full_name":"Administrator"}', now()),
        ('${alice}', '{"full_name":"Alice Alum"}', now()),
        ('${bob}', '{"full_name":"Bob Alum"}', now()),
        ('${unverified}', '{"full_name":"Unverified Alum"}', null);
    `);
    await db.exec(await readFile(new URL('../supabase/schema.sql', import.meta.url), 'utf8'));
    await db.query('insert into public.upaa_admins values ($1)', [admin]);
    async function asUser(id, role = 'authenticated') {
      await db.exec('reset role');
      await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id || '']);
      await db.exec(`set role ${role}`);
    }
    async function save(overrides = {}) {
      const input = {
        full_name: 'Alice Alum', phone: '+48 123 456 789', city: 'Warsaw', college: 'UP Diliman',
        graduation_year: 2015, photo_path: null, directory_consent: true, share_phone: false, privacy_accepted: true,
        ...overrides,
      };
      return db.query('select public.upaa_save_application($1,$2,$3,$4,$5,$6,$7,$8,$9) as status', Object.values(input));
    }
    async function review(id, status, note = '') {
      return db.query('select public.upaa_review_application($1,$2,$3)', [id, status, note]);
    }
    async function directory() {
      return (await db.query('select * from public.upaa_member_directory()')).rows;
    }
    async function photos() {
      return (await db.query("select name from storage.objects where bucket_id = 'upaa-member-photos'")).rows;
    }

    await asUser(null, 'anon');
    await assert.rejects(() => directory(), /permission denied/);
    await assert.rejects(() => db.query('select * from public.upaa_profiles'), /permission denied/);
    await asUser(unverified);
    await assert.rejects(() => db.query('select public.upaa_ensure_profile()'), /Verify your email/);

    await asUser(alice);
    assert.equal((await save()).rows[0].status, 'pending');
    await assert.rejects(() => directory(), /Only approved/);
    await assert.rejects(() => review(alice, 'approved'), /Administrator/);
    await assert.rejects(() => db.query("update public.upaa_profiles set status = 'approved'"), /permission denied/);
    await assert.rejects(() => db.query('insert into public.upaa_admins values ($1)', [alice]), /permission denied/);
    await assert.rejects(() => save({ privacy_accepted: null }), /privacy notice/);
    await assert.rejects(() => save({ phone: '-------' }), /contact number/);
    await assert.rejects(() => save({ graduation_year: 3000 }), /graduation/);
    await assert.rejects(() => db.query("insert into storage.objects (bucket_id,name) values ('upaa-member-photos',$1)", [`${bob}/other.png`]), /row-level security/);
    await db.query("insert into storage.objects (bucket_id,name) values ('upaa-member-photos',$1)", [`${alice}/photo.png`]);
    await save({ photo_path: `${alice}/photo.png` });

    await asUser(bob);
    await save({ full_name: 'Bob Alum', directory_consent: false });
    assert.equal((await db.query('select * from public.upaa_profiles')).rows.length, 1);
    assert.deepEqual(await photos(), []);
    await assert.rejects(() => save({ photo_path: `${alice}/photo.png` }), /does not belong/);

    await asUser(admin);
    await review(alice, 'approved');
    await review(bob, 'approved');
    await asUser(bob);
    let rows = await directory();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].id, alice);
    assert.equal(rows[0].phone, null);
    assert.equal(rows[0].email, undefined);
    assert.equal((await photos()).length, 1);
    assert.equal((await db.query('select * from public.upaa_profiles')).rows.length, 1);
    assert.equal((await db.query("delete from storage.objects where name = $1 returning name", [`${alice}/photo.png`])).rows.length, 0);
    assert.equal((await db.query("update storage.objects set name = 'stolen.png' returning name")).rows.length, 0);

    await asUser(alice);
    await save({ share_phone: true, photo_path: `${alice}/photo.png` });
    await asUser(bob);
    assert.equal((await directory())[0].phone, '+48 123 456 789');
    await asUser(alice);
    await save({ directory_consent: false, photo_path: `${alice}/photo.png` });
    await asUser(bob);
    assert.equal((await directory()).length, 0);
    assert.deepEqual(await photos(), []);

    await asUser(admin);
    await assert.rejects(() => review(bob, 'rejected'), /Explain the decision/);
    await review(bob, 'rejected', 'Please confirm your UP affiliation.');
    await asUser(bob);
    await assert.rejects(() => directory(), /Only approved/);
    assert.equal((await save({ full_name: 'Bob Alum' })).rows[0].status, 'pending');
    const resubmission = (await db.query('select status, review_note, reviewed_at from public.upaa_profiles')).rows[0];
    assert.deepEqual(resubmission, { status: 'pending', review_note: '', reviewed_at: null });
    await asUser(null, 'anon');
    assert.deepEqual(await photos(), []);
  } finally {
    await db.close();
  }
});

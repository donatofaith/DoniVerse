-- LOCAL DEVELOPMENT AND TESTS ONLY. Do not run on the live project.
-- The live project already has these tables, but their original SQL was never committed.
-- This version mirrors the live columns as read on 26 December 2026.

begin;

create table if not exists public.schools (
  id bigint generated always as identity primary key,
  name text not null,
  short_name text unique,
  slug text unique
);

create table if not exists public.departments (
  id bigint generated always as identity primary key,
  school_id bigint not null references public.schools(id) on delete cascade,
  name text not null,
  short_name text,
  slug text,
  unique (school_id, name)
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  matric_number text unique,
  school_id bigint references public.schools(id),
  department_id bigint references public.departments(id),
  level text check (level in ('100','200','300','400','500','600')),
  student_status text check (student_status in ('fresher','returning')),
  onboarding_completed boolean not null default false
);

create table if not exists public.places (
  id bigint generated always as identity primary key,
  name text not null,
  slug text not null unique,
  category text not null,
  short_name text,
  description text,
  latitude double precision not null,
  longitude double precision not null,
  building_name text,
  floor text,
  is_featured boolean not null default false,
  is_verified boolean not null default false,
  is_active boolean not null default true
);

alter table public.schools enable row level security;
alter table public.departments enable row level security;
drop policy if exists "Anyone can read schools" on public.schools;
create policy "Anyone can read schools" on public.schools for select using (true);
drop policy if exists "Anyone can read departments" on public.departments;
create policy "Anyone can read departments" on public.departments for select using (true);

commit;

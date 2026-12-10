create table if not exists raw_events (
  id bigint generated always as identity primary key,
  received_at timestamptz not null default now(),
  method text,
  path text,
  headers jsonb,
  body jsonb,
  body_text text
);
create index if not exists raw_events_received_at_idx on raw_events (received_at desc);
alter table raw_events enable row level security; -- no policies: only the service-role key can access

-- Staff acknowledgements ("I'm on it") for alerts, keyed by the alert's stable key.
create table if not exists acks (
  key text primary key,
  by_user text not null,
  at timestamptz not null default now()
);
-- Every amber/red alert the system has seen, for the alert history.
create table if not exists alerts (
  key text primary key,
  resident_id text not null,
  level text not null,
  text text not null,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
create index if not exists alerts_first_seen_idx on alerts (first_seen desc);
-- Staff accounts. Passwords are salted scrypt hashes ("scrypt$<salt>$<hash>"); never store plain text.
-- Add accounts directly in the database; there is deliberately no seed data in the repository.
create table if not exists staff (
  id bigint generated always as identity primary key,
  email text not null unique,
  display_name text not null,
  password_hash text not null,
  created_at timestamptz not null default now()
);
create index if not exists raw_events_type_id_idx on raw_events ((body->>'type'), id desc);
alter table acks enable row level security;
alter table alerts enable row level security;
alter table staff enable row level security; -- no policies: only the service-role key can access

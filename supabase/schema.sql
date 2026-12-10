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

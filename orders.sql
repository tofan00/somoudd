begin;
create table if not exists somoud.orders (
 ref text primary key, created timestamptz not null default now(),
 mode text not null check (mode in ('test','live')),
 provider text not null check (provider in ('card','paypal')),
 amount integer not null check (amount > 0),
 details jsonb not null,
 status text not null default 'pending' check(status in ('pending','paid','shipped','failed')),
 remote_id text unique, payment_id text unique, paid_at timestamptz
);
alter table somoud.orders enable row level security;
revoke all on somoud.orders from public,anon,authenticated;
create index if not exists orders_date on somoud.orders(created desc);
commit;

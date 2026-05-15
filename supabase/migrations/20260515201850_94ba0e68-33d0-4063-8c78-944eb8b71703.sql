
-- Tickets queue
create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  service text not null check (service in ('consulta','retorno','exames','vacina')),
  priority boolean not null default false,
  status text not null default 'waiting' check (status in ('waiting','called','done','cancelled')),
  counter text,
  called_at timestamptz,
  created_at timestamptz not null default now()
);

create index tickets_status_created_idx on public.tickets (status, created_at);
create index tickets_called_at_idx on public.tickets (called_at desc);

alter table public.tickets enable row level security;

create policy "Public read tickets"
  on public.tickets for select using (true);
create policy "Public insert tickets"
  on public.tickets for insert with check (true);
create policy "Public update tickets"
  on public.tickets for update using (true);

-- Panel settings (singleton)
create table public.panel_settings (
  id int primary key default 1,
  media_mode text not null default 'ads' check (media_mode in ('ads','tv','off')),
  tv_url text,
  ads jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  constraint panel_settings_singleton check (id = 1)
);

alter table public.panel_settings enable row level security;

create policy "Public read panel_settings"
  on public.panel_settings for select using (true);
create policy "Public update panel_settings"
  on public.panel_settings for update using (true);
create policy "Public insert panel_settings"
  on public.panel_settings for insert with check (true);

insert into public.panel_settings (id, media_mode, ads)
values (
  1,
  'ads',
  '[
    {"title":"Cuide do seu coração","subtitle":"Check-up cardiológico com 20% off neste mês.","accent":"#0d7a5f"},
    {"title":"Vacinação em dia","subtitle":"Gripe, HPV e febre amarela disponíveis sem agendamento.","accent":"#c9a84c"},
    {"title":"Telemedicina 24h","subtitle":"Consulte um clínico geral pelo aplicativo a qualquer hora.","accent":"#48788a"}
  ]'::jsonb
);

-- Realtime
alter publication supabase_realtime add table public.tickets;
alter publication supabase_realtime add table public.panel_settings;
alter table public.tickets replica identity full;
alter table public.panel_settings replica identity full;

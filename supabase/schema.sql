-- ═══════════════════════════════════════════════════════════════
-- Ñam · Esquema de Supabase. Pégalo completo en SQL Editor → Run.
-- Es seguro ejecutarlo más de una vez.
-- ═══════════════════════════════════════════════════════════════
create extension if not exists "pgcrypto";

-- Perfiles (1 por usuario de auth) ────────────────────────────────
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  avatar_url text,
  role text not null default 'customer' check (role in ('customer','courier','admin')),
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (new.id,
          coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email,'@',1)),
          new.raw_user_meta_data->>'avatar_url')
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Restaurantes y productos ────────────────────────────────────────
create table if not exists public.restaurants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  cuisine text not null,
  emoji text default '🍽️',
  image_url text,
  rating numeric(2,1) default 4.5,
  eta_min int default 20,
  eta_max int default 35,
  min_order int default 0,
  address text,
  lat double precision not null,
  lng double precision not null,
  is_open boolean default true,
  created_at timestamptz default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  name text not null,
  description text,
  price int not null check (price >= 0),      -- COP enteros
  category text default 'Platos',
  emoji text default '🍽️',
  image_url text,
  popular boolean default false,
  is_available boolean default true
);
create index if not exists products_rest_idx on public.products(restaurant_id);

-- Pedidos ─────────────────────────────────────────────────────────
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  restaurant_id uuid not null references public.restaurants(id),
  courier_id uuid references auth.users(id),
  status text not null default 'pending_payment'
    check (status in ('pending_payment','paid','preparing','ready','on_the_way','delivered','cancelled')),
  payment_status text not null default 'pending' check (payment_status in ('pending','approved','declined')),
  subtotal int not null, delivery_fee int not null, service_fee int not null, total int not null,
  delivery_address text not null,
  delivery_lat double precision not null,
  delivery_lng double precision not null,
  delivery_notes text,
  phone text,
  distance_km numeric(6,2),
  eta_minutes int,
  wompi_reference text unique,
  wompi_tx_id text,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  delivered_at timestamptz
);
create index if not exists orders_user_idx on public.orders(user_id, created_at desc);
create index if not exists orders_status_idx on public.orders(status);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  name text not null,
  unit_price int not null,
  qty int not null check (qty > 0)
);
create index if not exists order_items_idx on public.order_items(order_id);

-- Ubicación en vivo del repartidor (una fila por pedido) ──────────
create table if not exists public.courier_locations (
  order_id uuid primary key references public.orders(id) on delete cascade,
  courier_id uuid references auth.users(id),
  lat double precision not null,
  lng double precision not null,
  heading double precision,
  updated_at timestamptz not null default now()
);

-- Seguridad (RLS) ─────────────────────────────────────────────────
-- El backend usa la service key (se salta RLS). Estas reglas protegen el acceso directo
-- desde el navegador (Realtime y consultas con la clave anónima).
alter table public.profiles          enable row level security;
alter table public.restaurants       enable row level security;
alter table public.products          enable row level security;
alter table public.orders            enable row level security;
alter table public.order_items       enable row level security;
alter table public.courier_locations enable row level security;

drop policy if exists "perfil propio (leer)" on public.profiles;
create policy "perfil propio (leer)" on public.profiles for select using (auth.uid() = id);

drop policy if exists "perfil propio (editar)" on public.profiles;
create policy "perfil propio (editar)" on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id and role = (select role from public.profiles where id = auth.uid()));

drop policy if exists "catalogo publico" on public.restaurants;
create policy "catalogo publico" on public.restaurants for select using (true);
drop policy if exists "productos publicos" on public.products;
create policy "productos publicos" on public.products for select using (true);

drop policy if exists "pedidos propios" on public.orders;
create policy "pedidos propios" on public.orders for select using (auth.uid() = user_id);

drop policy if exists "items propios" on public.order_items;
create policy "items propios" on public.order_items for select
  using (exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()));

drop policy if exists "ubicacion del repartidor visible al cliente" on public.courier_locations;
create policy "ubicacion del repartidor visible al cliente" on public.courier_locations for select
  using (exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()));

-- Realtime: el mapa y el estado del pedido se actualizan solos
do $$ begin
  begin alter publication supabase_realtime add table public.courier_locations; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.orders;            exception when duplicate_object then null; end;
end $$;
alter table public.courier_locations replica identity full;
alter table public.orders replica identity full;

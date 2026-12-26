create table rooms(
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid(),
  title text not null check (length(title) between 1 and 60),
  start_date date not null,
  end_date date not null check (end_date - start_date between 0 and 61),
  slots text[] not null default '{}',
  locked date,
  keep_days int not null default 30 check (keep_days in (10, 15, 30, 90, 180)),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now()
);
create table members(
  room_id uuid references rooms on delete cascade,
  user_id uuid default auth.uid(),
  name text not null check (length(name) between 1 and 30),
  days text[] not null default '{}',
  slots text[] not null default '{}',
  joined_at timestamptz default now(),
  primary key (room_id, user_id)
);
create table messages(
  id bigint generated always as identity primary key,
  room_id uuid not null references rooms on delete cascade,
  user_id uuid not null default auth.uid(),
  body text not null check (length(body) between 1 and 500)
);

-- the server sets the deletion date; it can't be changed later
create function set_expiry() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' then new.created_at := old.created_at; new.keep_days := old.keep_days;
  else new.created_at := now(); end if;
  new.expires_at := new.created_at + make_interval(days => new.keep_days);
  return new;
end $$;
create trigger room_expiry before insert or update on rooms for each row execute function set_expiry();

create function is_member(r uuid) returns boolean language sql stable security definer set search_path = public
as $$ select exists(select 1 from members m join rooms x on x.id = m.room_id where m.room_id = r and m.user_id = auth.uid() and x.expires_at > now()) $$;
create function room_title(r uuid) returns text language sql stable security definer set search_path = public
as $$ select title from rooms where id = r and expires_at > now() $$;

alter table rooms enable row level security;
alter table members enable row level security;
alter table messages enable row level security;

create policy "read room" on rooms for select using (expires_at > now() and (owner = auth.uid() or is_member(id)));
create policy "create room" on rooms for insert with check (owner = auth.uid());
create policy "edit room" on rooms for update using (owner = auth.uid()) with check (owner = auth.uid());
create policy "read members" on members for select using (is_member(room_id));
create policy "join" on members for insert with check (user_id = auth.uid() and room_title(room_id) is not null);
create policy "edit self" on members for update using (user_id = auth.uid()) with check (user_id = auth.uid() and is_member(room_id));
create policy "read chat" on messages for select using (is_member(room_id));
create policy "send chat" on messages for insert with check (user_id = auth.uid() and is_member(room_id));

-- one secret key per member, used by the private link
create table keys(
  key uuid primary key default gen_random_uuid(),
  room_id uuid not null,
  user_id uuid not null,
  unique (room_id, user_id),
  foreign key (room_id, user_id) references members on delete cascade on update cascade
);
alter table keys enable row level security;
create policy "read own key" on keys for select using (user_id = auth.uid());
grant select on keys to authenticated;

create function make_key() returns trigger language plpgsql security definer set search_path = public
as $$ begin insert into keys(room_id, user_id) values (new.room_id, new.user_id); return new; end $$;
create trigger member_key after insert on members for each row execute function make_key();

create function claim(k uuid) returns void language plpgsql security definer set search_path = public
as $$
declare r uuid; old uuid;
begin
  select room_id, user_id into r, old from keys where key = k;
  if r is null or room_title(r) is null or auth.uid() is null then raise exception 'This private link is not valid'; end if;
  if old = auth.uid() then return; end if;
  if exists (select 1 from rooms where id = r and owner = auth.uid()) then
    raise exception 'This browser already owns the room'; end if;
  delete from members where room_id = r and user_id = auth.uid();
  update members set user_id = auth.uid() where room_id = r and user_id = old;
  update messages set user_id = auth.uid() where room_id = r and user_id = old;
  update rooms set owner = auth.uid() where id = r and owner = old;
end $$;

grant select, insert, update on rooms, members to authenticated;
grant select, insert on messages to authenticated;
alter publication supabase_realtime add table rooms, members, messages;

-- every hour, delete expired rooms; members, keys and chat go with them
create extension if not exists pg_cron;
select cron.schedule('delete-expired-rooms', '0 * * * *', $$delete from public.rooms where expires_at < now()$$);

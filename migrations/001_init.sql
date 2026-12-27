create table if not exists profiles (
  id text primary key,
  viewer_key text not null unique,
  display_name text not null,
  is_admin boolean not null default false,
  muted boolean not null default false,
  banned boolean not null default false,
  last_seen timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists rooms (
  id text primary key,
  slug text not null unique,
  name text not null,
  description text not null default '',
  kind text not null default 'public',
  created_by text,
  archived boolean not null default false,
  announcement text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists room_members (
  room_id text not null references rooms(id),
  profile_id text not null references profiles(id),
  last_read_at timestamptz not null default now(),
  primary key (room_id, profile_id)
);

create table if not exists messages (
  id text primary key,
  room_id text not null references rooms(id),
  profile_id text not null references profiles(id),
  body text not null,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists settings (
  key text primary key,
  value text not null
);

create index if not exists messages_room_created_idx on messages (room_id, created_at);
create index if not exists profiles_last_seen_idx on profiles (last_seen);

insert into profiles (id, viewer_key, display_name, is_admin)
values ('system', 'system', 'Mehfil', true)
on conflict (id) do nothing;

insert into rooms (id, slug, name, description, kind, created_by, announcement)
values
  ('room-general', 'general', 'General', 'Open chat for everyone on this domain.', 'public', 'system', 'Keep it kind. Admins can pin a note here.'),
  ('room-announcements', 'announcements', 'Announcements', 'Updates from the people who run this chat.', 'public', 'system', 'Only admins post in Announcements.'),
  ('room-help', 'help', 'Help Desk', 'Ask how the rooms, names, or ads work.', 'public', 'system', '')
on conflict (id) do nothing;

insert into settings (key, value)
values
  ('site_name', 'Mehfil'),
  ('welcome', 'Pick a room, set your name, and start talking. Everything here is managed from this domain.'),
  ('ads_enabled', 'true'),
  ('ads_banner', 'true'),
  ('ads_inline', 'true'),
  ('allow_dms', 'true'),
  ('allow_new_rooms', 'true'),
  ('announcement', 'Welcome to Mehfil. Be respectful, and use Help Desk if you get stuck.')
on conflict (key) do nothing;

insert into messages (id, room_id, profile_id, body)
values
  ('msg-welcome-1', 'room-general', 'system', 'Welcome to Mehfil. This is the main room for the domain.'),
  ('msg-welcome-2', 'room-announcements', 'system', 'Admins can post updates here. Everyone else can read them.'),
  ('msg-welcome-3', 'room-help', 'system', 'Need a new room, a name change, or ads turned off? Ask an admin, or open Manage if you run this domain.')
on conflict (id) do nothing;

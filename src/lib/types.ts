export type Profile = {
  id: string;
  viewer_key: string;
  display_name: string;
  is_admin: boolean;
  muted: boolean;
  banned: boolean;
  last_seen: string;
  created_at: string;
};

export type Room = {
  id: string;
  slug: string;
  name: string;
  description: string;
  kind: "public" | "dm";
  created_by: string | null;
  archived: boolean;
  announcement: string;
  created_at: string;
  unread?: number;
  last_message?: string | null;
  last_at?: string | null;
  peer_name?: string | null;
};

export type Message = {
  id: string;
  room_id: string;
  profile_id: string;
  display_name: string;
  body: string;
  created_at: string;
  deleted_at: string | null;
  mine: boolean;
};

export type Settings = {
  site_name: string;
  welcome: string;
  ads_enabled: boolean;
  ads_banner: boolean;
  ads_inline: boolean;
  allow_dms: boolean;
  allow_new_rooms: boolean;
  announcement: string;
};

export type Me = {
  id: string;
  displayName: string;
  isAdmin: boolean;
  muted: boolean;
  banned: boolean;
  simulated: boolean;
};

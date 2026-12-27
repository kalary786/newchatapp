# Mehfil

Mehfil is a domain chat app. People open the site, pick a name, join rooms, and send direct messages. Admins manage rooms, members, announcements, and ads from `/admin` on the same domain.

Chat messages, rooms, and member names are stored in the app database. Ads are the only part that comes from Firebase and Google ad slots.

## Run locally

```bash
npm install
npm run dev
```

The dev server listens on [http://127.0.0.1:43147](http://127.0.0.1:43147).

Local data is kept in `.pglite/`. The published app uses its own Postgres database.

## Ads

Until Firebase and ad values are set, the chat shows labeled sample ads. After those values are added in App Secrets, the app loads Firebase and the live ad slots. No republish is needed for the secrets themselves.

## Manage

Open `/admin` to:

- rename the site and set the welcome banner
- turn direct messages, new rooms, and ads on or off
- rename, pin, or archive rooms
- mute, ban, or promote members

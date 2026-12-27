"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Hash,
  Menu,
  MessageCircle,
  Plus,
  Search,
  Send,
  Settings as SettingsIcon,
  Trash2,
  Users,
} from "lucide-react";
import { AdSlot } from "@/components/ads/ad-slot";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import type { Me, Message, Room, Settings } from "@/lib/types";

type Person = { id: string; display_name: string; last_seen: string; is_admin: boolean };
type AdsPublic = { firebaseReady: boolean; adsReady: boolean; sample: boolean };
type AdsConfig = {
  firebaseReady: boolean;
  adsReady: boolean;
  sample: boolean;
  firebase: {
    apiKey: string;
    authDomain: string;
    projectId: string;
    appId: string;
    measurementId: string;
  } | null;
  adClient: string;
  bannerSlot: string;
  inlineSlot: string;
};

type Bootstrap = {
  me: Me;
  settings: Settings;
  rooms: Room[];
  people: Person[];
  ads: AdsPublic;
};

function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function timeLabel(value: string) {
  return new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function ChatApp() {
  const [data, setData] = useState<Bootstrap | null>(null);
  const [adsConfig, setAdsConfig] = useState<AdsConfig | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [roomId, setRoomId] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [sending, setSending] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [nameOpen, setNameOpen] = useState(false);
  const [roomOpen, setRoomOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [roomName, setRoomName] = useState("");
  const [roomDesc, setRoomDesc] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadBootstrap = useCallback(async () => {
    const response = await fetch("/api/bootstrap", { cache: "no-store" });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "Chat could not load.");
    setData(payload);
    setRoomId((current) => current || payload.rooms.find((room: Room) => room.slug === "general")?.id || payload.rooms[0]?.id || "");
    if (payload.me.displayName.startsWith("Guest ")) {
      setNameDraft("");
      setNameOpen(true);
    }
    return payload as Bootstrap;
  }, []);

  const loadMessages = useCallback(async (id: string) => {
    if (!id) return;
    const response = await fetch(`/api/rooms/${id}/messages`, { cache: "no-store" });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "Messages could not load.");
    setMessages(payload.messages);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await loadBootstrap();
        const ads = await fetch("/api/ads/config", { cache: "no-store" });
        if (ads.ok) setAdsConfig(await ads.json());
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Chat could not load.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadBootstrap]);

  useEffect(() => {
    if (!roomId) return;
    let cancelled = false;
    (async () => {
      try {
        await loadMessages(roomId);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Messages could not load.");
      }
    })();
    const timer = window.setInterval(() => {
      void loadMessages(roomId).catch(() => undefined);
      void loadBootstrap().catch(() => undefined);
    }, 2200);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [roomId, loadMessages, loadBootstrap]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, roomId]);

  const rooms = data?.rooms;
  const people = data?.people ?? [];
  const activeRoom = rooms?.find((room) => room.id === roomId) ?? null;
  const filteredRooms = useMemo(() => {
    const list = rooms ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter((room) =>
      `${room.name} ${room.peer_name ?? ""} ${room.description}`.toLowerCase().includes(q),
    );
  }, [rooms, query]);

  async function sendMessage() {
    if (!roomId || !draft.trim() || sending) return;
    setSending(true);
    setError("");
    try {
      const response = await fetch(`/api/rooms/${roomId}/messages`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body: draft }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Message was not sent.");
      setDraft("");
      await loadMessages(roomId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Message was not sent.");
    } finally {
      setSending(false);
    }
  }

  async function saveName() {
    const response = await fetch("/api/me", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ displayName: nameDraft }),
    });
    const payload = await response.json();
    if (!response.ok) {
      setError(payload.error || "Name was not saved.");
      return;
    }
    setNameOpen(false);
    await loadBootstrap();
  }

  async function createRoom() {
    const response = await fetch("/api/rooms", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: roomName, description: roomDesc }),
    });
    const payload = await response.json();
    if (!response.ok) {
      setError(payload.error || "Room was not created.");
      return;
    }
    setRoomOpen(false);
    setRoomName("");
    setRoomDesc("");
    await loadBootstrap();
    setRoomId(payload.id);
  }

  async function startDm(profileId: string) {
    const response = await fetch("/api/dm", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ profileId }),
    });
    const payload = await response.json();
    if (!response.ok) {
      setError(payload.error || "Direct message could not start.");
      return;
    }
    await loadBootstrap();
    setRoomId(payload.id);
    setNavOpen(false);
  }

  async function removeMessage(id: string) {
    const response = await fetch("/api/admin/messages", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (response.ok) await loadMessages(roomId);
  }

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-4 py-4">
        <div>
          <p className="font-heading text-lg tracking-tight">{data?.settings.site_name ?? "Mehfil"}</p>
          <p className="text-xs text-white/55">Domain chat</p>
        </div>
        {data?.me.isAdmin ? (
          <Button variant="ghost" size="icon-sm" nativeButton={false} render={<Link href="/admin" />}>
            <SettingsIcon />
          </Button>
        ) : null}
      </div>
      <div className="px-4 pb-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-white/40" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search rooms"
            className="border-white/10 bg-white/5 pl-8 text-white placeholder:text-white/35"
          />
        </div>
      </div>
      <ScrollArea className="flex-1 px-2">
        <p className="px-2 pb-2 text-[11px] font-semibold tracking-[0.16em] text-white/40 uppercase">Rooms</p>
        {filteredRooms
          .filter((room) => room.kind === "public")
          .map((room) => (
            <button
              key={room.id}
              type="button"
              onClick={() => {
                setRoomId(room.id);
                setNavOpen(false);
              }}
              className={`mb-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm ${
                room.id === roomId ? "bg-amber-400/15 text-amber-50" : "text-white/80 hover:bg-white/5"
              }`}
            >
              <Hash className="size-4 shrink-0 opacity-70" />
              <span className="flex-1 truncate">{room.name}</span>
              {room.unread ? <Badge className="bg-amber-400 text-stone-950">{room.unread}</Badge> : null}
            </button>
          ))}
        <div className="mt-4 flex items-center justify-between px-2 pb-2">
          <p className="text-[11px] font-semibold tracking-[0.16em] text-white/40 uppercase">Direct</p>
        </div>
        {filteredRooms
          .filter((room) => room.kind === "dm")
          .map((room) => (
            <button
              key={room.id}
              type="button"
              onClick={() => {
                setRoomId(room.id);
                setNavOpen(false);
              }}
              className={`mb-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm ${
                room.id === roomId ? "bg-amber-400/15 text-amber-50" : "text-white/80 hover:bg-white/5"
              }`}
            >
              <MessageCircle className="size-4 shrink-0 opacity-70" />
              <span className="flex-1 truncate">{room.peer_name || room.name}</span>
              {room.unread ? <Badge className="bg-amber-400 text-stone-950">{room.unread}</Badge> : null}
            </button>
          ))}
        <p className="mt-4 px-2 pb-2 text-[11px] font-semibold tracking-[0.16em] text-white/40 uppercase">People</p>
        {people.length === 0 ? (
          <p className="px-3 py-2 text-xs text-white/45">No one else is here yet. Share the domain link.</p>
        ) : (
          people.map((person) => (
            <button
              key={person.id}
              type="button"
              onClick={() => void startDm(person.id)}
              className="mb-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-white/80 hover:bg-white/5"
            >
              <Avatar size="sm">
                <AvatarFallback>{initials(person.display_name)}</AvatarFallback>
              </Avatar>
              <span className="truncate">{person.display_name}</span>
            </button>
          ))
        )}
      </ScrollArea>
      <div className="space-y-3 border-t border-white/10 p-4">
        {data?.settings.ads_enabled && data.settings.ads_banner ? (
          <AdSlot config={adsConfig} kind="banner" enabled />
        ) : null}
        <Button className="w-full bg-amber-400 text-stone-950 hover:bg-amber-300" onClick={() => setRoomOpen(true)}>
          <Plus /> New room
        </Button>
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#14110d] text-amber-50">
        <p>Opening Mehfil…</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#14110d] px-6 text-center text-amber-50">
        <div>
          <p className="text-lg font-medium">Chat could not load</p>
          <p className="mt-2 text-sm text-white/60">{error || "Refresh the page and try again."}</p>
        </div>
      </div>
    );
  }

  if (data.me.banned) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#14110d] px-6 text-center text-amber-50">
        <div>
          <p className="text-lg font-medium">This account is banned</p>
          <p className="mt-2 text-sm text-white/60">Ask an admin on this domain if you think that is a mistake.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh bg-[#14110d] text-amber-50">
      <aside className="hidden w-80 shrink-0 border-r border-white/10 bg-[#1b1712] md:block">{sidebar}</aside>
      <Sheet open={navOpen} onOpenChange={setNavOpen}>
        <SheetContent side="left" className="w-80 border-white/10 bg-[#1b1712] p-0 text-amber-50">
          <SheetHeader className="sr-only">
            <SheetTitle>Rooms</SheetTitle>
          </SheetHeader>
          {sidebar}
        </SheetContent>
      </Sheet>

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
          <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setNavOpen(true)}>
            <Menu />
          </Button>
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">
              {activeRoom?.kind === "dm" ? activeRoom.peer_name || activeRoom.name : activeRoom?.name || "Pick a room"}
            </p>
            <p className="truncate text-xs text-white/50">{activeRoom?.description || data.settings.welcome}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setNameDraft(data.me.displayName);
              setNameOpen(true);
            }}
            className="flex items-center gap-2 rounded-full border border-white/10 px-2 py-1 text-sm"
          >
            <Avatar size="sm">
              <AvatarFallback>{initials(data.me.displayName)}</AvatarFallback>
            </Avatar>
            <span className="hidden sm:inline">{data.me.displayName}</span>
          </button>
        </header>

        {data.settings.announcement ? (
          <div className="border-b border-amber-400/20 bg-amber-400/10 px-4 py-2 text-sm text-amber-50">
            {data.settings.announcement}
          </div>
        ) : null}

        {data.me.simulated ? (
          <div className="border-b border-white/10 px-4 py-2 text-xs text-white/50">
            Local preview is using a simulated viewer, not a real signed-in person.
          </div>
        ) : null}

        <div className="flex min-h-0 flex-1">
          <section className="flex min-w-0 flex-1 flex-col">
            <ScrollArea className="flex-1 px-4 py-4">
              {activeRoom?.announcement ? (
                <p className="mb-4 rounded-2xl bg-white/5 px-4 py-3 text-sm text-white/70">{activeRoom.announcement}</p>
              ) : null}
              {messages.length === 0 ? (
                <div className="flex h-64 flex-col items-center justify-center text-center text-white/50">
                  <Users className="mb-3 size-8" />
                  <p>No messages yet. Say hello.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {messages.map((message, index) => (
                    <div key={message.id}>
                      {data.settings.ads_enabled && data.settings.ads_inline && index === 4 ? (
                        <div className="mb-3">
                          <AdSlot config={adsConfig} kind="inline" enabled />
                        </div>
                      ) : null}
                      <article className={`flex ${message.mine ? "justify-end" : "justify-start"}`}>
                        <div
                          className={`max-w-[85%] rounded-2xl px-3 py-2 ${
                            message.mine ? "bg-amber-400 text-stone-950" : "bg-white/8 text-amber-50"
                          }`}
                        >
                          <div className="mb-1 flex items-center gap-2 text-[11px] opacity-70">
                            <span>{message.display_name}</span>
                            <span>{timeLabel(message.created_at)}</span>
                            {(message.mine || data.me.isAdmin) && !message.deleted_at ? (
                              <button type="button" onClick={() => void removeMessage(message.id)} aria-label="Delete message">
                                <Trash2 className="size-3" />
                              </button>
                            ) : null}
                          </div>
                          <p className="whitespace-pre-wrap break-words text-sm">
                            {message.deleted_at ? "This message was deleted." : message.body}
                          </p>
                        </div>
                      </article>
                    </div>
                  ))}
                  <div ref={bottomRef} />
                </div>
              )}
            </ScrollArea>
            <form
              className="border-t border-white/10 p-3"
              onSubmit={(event) => {
                event.preventDefault();
                void sendMessage();
              }}
            >
              {error ? <p className="mb-2 text-sm text-red-300">{error}</p> : null}
              {data.me.muted ? (
                <p className="text-sm text-white/55">You are muted, so you can read but not send.</p>
              ) : (
                <div className="flex items-end gap-2">
                  <Textarea
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    placeholder={
                      activeRoom?.slug === "announcements" && !data.me.isAdmin
                        ? "Only admins can post here"
                        : "Write a message"
                    }
                    disabled={activeRoom?.slug === "announcements" && !data.me.isAdmin}
                    className="min-h-12 border-white/10 bg-white/5 text-white placeholder:text-white/35"
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.shiftKey) {
                        event.preventDefault();
                        void sendMessage();
                      }
                    }}
                  />
                  <Button
                    type="submit"
                    disabled={sending || !draft.trim()}
                    className="bg-amber-400 text-stone-950 hover:bg-amber-300"
                  >
                    <Send />
                  </Button>
                </div>
              )}
            </form>
          </section>
        </div>
      </main>

      <Dialog open={nameOpen} onOpenChange={setNameOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Your chat name</DialogTitle>
            <DialogDescription>This is the name other people see in rooms and direct messages.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="display-name">Name</Label>
            <Input
              id="display-name"
              value={nameDraft}
              onChange={(event) => setNameDraft(event.target.value)}
              placeholder="Ayesha"
            />
          </div>
          <DialogFooter>
            <Button onClick={() => void saveName()}>Save name</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={roomOpen} onOpenChange={setRoomOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New room</DialogTitle>
            <DialogDescription>Rooms stay on this domain. Anyone who opens the chat can join public rooms.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="room-name">Room name</Label>
              <Input id="room-name" value={roomName} onChange={(event) => setRoomName(event.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="room-desc">Short description</Label>
              <Input id="room-desc" value={roomDesc} onChange={(event) => setRoomDesc(event.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => void createRoom()}>Create room</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

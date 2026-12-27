"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import type { Room, Settings } from "@/lib/types";

type AdminUser = {
  id: string;
  display_name: string;
  is_admin: boolean;
  muted: boolean;
  banned: boolean;
  last_seen: string;
};

type Overview = {
  settings: Settings;
  rooms: Room[];
  users: AdminUser[];
  stats: { users: number; messages: number; rooms: number };
  ads: { firebaseReady: boolean; adsReady: boolean; sample: boolean; projectId: string };
};

export function AdminApp() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [settings, setSettings] = useState<Settings | null>(null);

  async function load() {
    const response = await fetch("/api/admin/overview", { cache: "no-store" });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "Admin could not load.");
    setData(payload);
    setSettings(payload.settings);
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await load();
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Admin could not load.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function saveSettings() {
    if (!settings) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(settings),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Settings were not saved.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Settings were not saved.");
    } finally {
      setSaving(false);
    }
  }

  async function updateUser(id: string, patch: Partial<AdminUser>) {
    const response = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    if (response.ok) await load();
  }

  async function updateRoom(id: string, patch: Partial<Room>) {
    const response = await fetch("/api/admin/rooms", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    if (response.ok) await load();
  }

  if (error && !data) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#14110d] px-6 text-center text-amber-50">
        <div>
          <p className="text-lg font-medium">Manage is closed</p>
          <p className="mt-2 text-sm text-white/60">{error}</p>
          <Button className="mt-4" nativeButton={false} render={<Link href="/" />}>
            Back to chat
          </Button>
        </div>
      </div>
    );
  }

  if (!data || !settings) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#14110d] text-amber-50">
        Opening manage…
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#14110d] text-amber-50">
      <header className="flex items-center gap-3 border-b border-white/10 px-4 py-4">
        <Button variant="ghost" size="icon" nativeButton={false} render={<Link href="/" />}>
          <ArrowLeft />
        </Button>
        <div>
          <p className="font-heading text-lg">Manage {settings.site_name}</p>
          <p className="text-xs text-white/50">Rooms, people, ads, and domain settings</p>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6">
        {error ? <p className="text-sm text-red-300">{error}</p> : null}
        <div className="grid gap-3 sm:grid-cols-3">
          <Card className="border-white/10 bg-white/5 text-amber-50">
            <CardHeader>
              <CardDescription>People</CardDescription>
              <CardTitle>{data.stats.users}</CardTitle>
            </CardHeader>
          </Card>
          <Card className="border-white/10 bg-white/5 text-amber-50">
            <CardHeader>
              <CardDescription>Messages</CardDescription>
              <CardTitle>{data.stats.messages}</CardTitle>
            </CardHeader>
          </Card>
          <Card className="border-white/10 bg-white/5 text-amber-50">
            <CardHeader>
              <CardDescription>Open rooms</CardDescription>
              <CardTitle>{data.stats.rooms}</CardTitle>
            </CardHeader>
          </Card>
        </div>

        <Tabs defaultValue="settings">
          <TabsList>
            <TabsTrigger value="settings">Settings</TabsTrigger>
            <TabsTrigger value="rooms">Rooms</TabsTrigger>
            <TabsTrigger value="people">People</TabsTrigger>
            <TabsTrigger value="ads">Ads</TabsTrigger>
          </TabsList>

          <TabsContent value="settings" className="mt-4">
            <Card className="border-white/10 bg-white/5 text-amber-50">
              <CardHeader>
                <CardTitle>Domain settings</CardTitle>
                <CardDescription>These controls apply to everyone who opens this chat.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="site-name">Site name</Label>
                  <Input
                    id="site-name"
                    value={settings.site_name}
                    onChange={(event) => setSettings({ ...settings, site_name: event.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="welcome">Welcome line</Label>
                  <Textarea
                    id="welcome"
                    value={settings.welcome}
                    onChange={(event) => setSettings({ ...settings, welcome: event.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="announcement">Banner announcement</Label>
                  <Textarea
                    id="announcement"
                    value={settings.announcement}
                    onChange={(event) => setSettings({ ...settings, announcement: event.target.value })}
                  />
                </div>
                <label className="flex items-center justify-between gap-3 text-sm">
                  Allow direct messages
                  <Switch
                    checked={settings.allow_dms}
                    onCheckedChange={(checked) => setSettings({ ...settings, allow_dms: Boolean(checked) })}
                  />
                </label>
                <label className="flex items-center justify-between gap-3 text-sm">
                  Allow new rooms
                  <Switch
                    checked={settings.allow_new_rooms}
                    onCheckedChange={(checked) => setSettings({ ...settings, allow_new_rooms: Boolean(checked) })}
                  />
                </label>
                <Button onClick={() => void saveSettings()} disabled={saving}>
                  {saving ? "Saving…" : "Save settings"}
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="rooms" className="mt-4 space-y-3">
            {data.rooms.map((room) => (
              <Card key={room.id} className="border-white/10 bg-white/5 text-amber-50">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    {room.name}
                    <Badge variant="secondary">{room.kind}</Badge>
                    {room.archived ? <Badge variant="destructive">Archived</Badge> : null}
                  </CardTitle>
                  <CardDescription>{room.description || "No description"}</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    onClick={() => {
                      const name = window.prompt("Room name", room.name);
                      if (name) void updateRoom(room.id, { name });
                    }}
                  >
                    Rename
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      const announcement = window.prompt("Room announcement", room.announcement);
                      if (announcement != null) void updateRoom(room.id, { announcement });
                    }}
                  >
                    Pin note
                  </Button>
                  <Button variant="outline" onClick={() => void updateRoom(room.id, { archived: !room.archived })}>
                    {room.archived ? "Restore" : "Archive"}
                  </Button>
                </CardContent>
              </Card>
            ))}
          </TabsContent>

          <TabsContent value="people" className="mt-4 space-y-3">
            {data.users.length === 0 ? (
              <p className="text-sm text-white/55">No members yet.</p>
            ) : (
              data.users.map((user) => (
                <Card key={user.id} className="border-white/10 bg-white/5 text-amber-50">
                  <CardHeader>
                    <CardTitle className="flex flex-wrap items-center gap-2">
                      {user.display_name}
                      {user.is_admin ? <Badge>Admin</Badge> : null}
                      {user.muted ? <Badge variant="secondary">Muted</Badge> : null}
                      {user.banned ? <Badge variant="destructive">Banned</Badge> : null}
                    </CardTitle>
                    <CardDescription>Last seen {new Date(user.last_seen).toLocaleString()}</CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-wrap gap-2">
                    <Button variant="outline" onClick={() => void updateUser(user.id, { muted: !user.muted })}>
                      {user.muted ? "Unmute" : "Mute"}
                    </Button>
                    <Button variant="outline" onClick={() => void updateUser(user.id, { banned: !user.banned })}>
                      {user.banned ? "Unban" : "Ban"}
                    </Button>
                    <Button variant="outline" onClick={() => void updateUser(user.id, { is_admin: !user.is_admin })}>
                      {user.is_admin ? "Remove admin" : "Make admin"}
                    </Button>
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>

          <TabsContent value="ads" className="mt-4">
            <Card className="border-white/10 bg-white/5 text-amber-50">
              <CardHeader>
                <CardTitle>Firebase ads</CardTitle>
                <CardDescription>
                  Ads come from your Firebase project and Google ad slots. Chat, rooms, and people stay in this app.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-white/70">
                  Firebase: {data.ads.firebaseReady ? `connected${data.ads.projectId ? ` · ${data.ads.projectId}` : ""}` : "waiting for App Secrets"}
                </p>
                <p className="text-sm text-white/70">
                  Live ads: {data.ads.adsReady ? "ad slots are set" : "showing sample placeholders"}
                </p>
                <label className="flex items-center justify-between gap-3 text-sm">
                  Show ads
                  <Switch
                    checked={settings.ads_enabled}
                    onCheckedChange={(checked) => setSettings({ ...settings, ads_enabled: Boolean(checked) })}
                  />
                </label>
                <label className="flex items-center justify-between gap-3 text-sm">
                  Sidebar banner
                  <Switch
                    checked={settings.ads_banner}
                    onCheckedChange={(checked) => setSettings({ ...settings, ads_banner: Boolean(checked) })}
                  />
                </label>
                <label className="flex items-center justify-between gap-3 text-sm">
                  Inline chat ad
                  <Switch
                    checked={settings.ads_inline}
                    onCheckedChange={(checked) => setSettings({ ...settings, ads_inline: Boolean(checked) })}
                  />
                </label>
                <Button onClick={() => void saveSettings()} disabled={saving}>
                  Save ad settings
                </Button>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

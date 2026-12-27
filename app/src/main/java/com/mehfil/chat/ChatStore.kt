package com.mehfil.chat

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

data class Person(
    val id: String,
    val name: String,
    val muted: Boolean = false,
    val banned: Boolean = false,
)

data class Room(
    val id: String,
    val name: String,
    val description: String,
    val kind: String,
    val announcement: String = "",
    val archived: Boolean = false,
    val memberIds: List<String> = emptyList(),
)

data class ChatMessage(
    val id: String,
    val roomId: String,
    val authorId: String,
    val authorName: String,
    val body: String,
    val createdAt: Long,
    val deleted: Boolean = false,
)

data class AppSettings(
    val siteName: String = "Mehfil",
    val announcement: String = "Welcome to Mehfil. Be respectful.",
    val adsEnabled: Boolean = true,
    val allowRooms: Boolean = true,
    val allowDms: Boolean = true,
)

class ChatStore(context: Context) {
    private val prefs = context.getSharedPreferences("mehfil", Context.MODE_PRIVATE)

    var myId: String = prefs.getString("my_id", null) ?: UUID.randomUUID().toString().also {
        prefs.edit().putString("my_id", it).apply()
    }
        private set

    var myName: String = prefs.getString("my_name", "") ?: ""
        private set

    var settings: AppSettings = readSettings()
        private set

    private val people = mutableListOf<Person>()
    private val rooms = mutableListOf<Room>()
    private val messages = mutableListOf<ChatMessage>()

    init {
        load()
        if (rooms.isEmpty()) seed()
        ensureMe()
    }

    fun setName(name: String) {
        myName = name.trim().take(32)
        prefs.edit().putString("my_name", myName).apply()
        val index = people.indexOfFirst { it.id == myId }
        if (index >= 0) people[index] = people[index].copy(name = myName)
        save()
    }

    fun me(): Person = people.first { it.id == myId }

    fun visibleRooms(): List<Room> = rooms.filter { room ->
        !room.archived && (room.kind == "public" || myId in room.memberIds)
    }

    fun room(id: String): Room? = rooms.firstOrNull { it.id == id && !it.archived }

    fun messagesFor(roomId: String): List<ChatMessage> =
        messages.filter { it.roomId == roomId }.sortedBy { it.createdAt }

    fun people(): List<Person> = people.filter { it.id != myId && !it.banned }

    fun send(roomId: String, body: String): String? {
        val text = body.trim()
        if (text.isEmpty()) return "Write a message."
        if (text.length > 2000) return "Message is too long."
        val person = me()
        if (person.banned) return "This account is banned."
        if (person.muted) return "You are muted."
        val room = room(roomId) ?: return "Room not found."
        if (room.kind == "dm" && !settings.allowDms) return "Direct messages are off."
        messages += ChatMessage(
            id = UUID.randomUUID().toString(),
            roomId = roomId,
            authorId = myId,
            authorName = myName.ifBlank { "Me" },
            body = text,
            createdAt = System.currentTimeMillis(),
        )
        save()
        return null
    }

    fun deleteMessage(id: String) {
        val index = messages.indexOfFirst { it.id == id }
        if (index >= 0) {
            messages[index] = messages[index].copy(deleted = true, body = "")
            save()
        }
    }

    fun createRoom(name: String, description: String): String? {
        if (!settings.allowRooms) return "New rooms are closed."
        val clean = name.trim()
        if (clean.length < 2) return "Give the room a name."
        rooms += Room(
            id = UUID.randomUUID().toString(),
            name = clean.take(40),
            description = description.trim().take(140),
            kind = "public",
        )
        save()
        return null
    }

    fun openDm(personId: String): String? {
        if (!settings.allowDms) return null
        val other = people.firstOrNull { it.id == personId } ?: return null
        val existing = rooms.firstOrNull {
            it.kind == "dm" && myId in it.memberIds && personId in it.memberIds
        }
        if (existing != null) return existing.id
        val room = Room(
            id = UUID.randomUUID().toString(),
            name = other.name,
            description = "Direct message",
            kind = "dm",
            memberIds = listOf(myId, personId),
        )
        rooms += room
        save()
        return room.id
    }

    fun updateSettings(next: AppSettings) {
        settings = next
        save()
    }

    fun updateRoom(id: String, name: String? = null, announcement: String? = null, archived: Boolean? = null) {
        val index = rooms.indexOfFirst { it.id == id }
        if (index < 0) return
        val current = rooms[index]
        rooms[index] = current.copy(
            name = name?.trim()?.take(40)?.ifBlank { current.name } ?: current.name,
            announcement = announcement ?: current.announcement,
            archived = archived ?: current.archived,
        )
        save()
    }

    fun updatePerson(id: String, muted: Boolean? = null, banned: Boolean? = null) {
        val index = people.indexOfFirst { it.id == id }
        if (index < 0 || id == myId) return
        people[index] = people[index].copy(
            muted = muted ?: people[index].muted,
            banned = banned ?: people[index].banned,
        )
        save()
    }

    fun allRooms(): List<Room> = rooms.toList()

    fun allPeople(): List<Person> = people.filter { it.id != "system" }

    private fun ensureMe() {
        if (people.none { it.id == myId }) {
            people += Person(myId, myName.ifBlank { "Me" })
            save()
        }
    }

    private fun seed() {
        people += Person("system", "Mehfil")
        people += Person("sample-ayesha", "Ayesha")
        people += Person("sample-bilal", "Bilal")
        rooms += Room("general", "General", "Open chat for everyone.", "public", "Keep it kind.")
        rooms += Room("announcements", "Announcements", "Updates from the admin.", "public")
        rooms += Room("help", "Help Desk", "Ask how rooms and ads work.", "public")
        val now = System.currentTimeMillis()
        messages += ChatMessage("m1", "general", "system", "Mehfil", "Welcome to Mehfil. This chat is saved on this phone.", now - 60_000)
        messages += ChatMessage("m2", "general", "sample-ayesha", "Ayesha", "Salam, the General room is open.", now - 30_000)
        messages += ChatMessage("m3", "help", "system", "Mehfil", "Open Manage to rename rooms, mute people, or turn ads off.", now - 20_000)
        save()
    }

    private fun load() {
        people.clear()
        rooms.clear()
        messages.clear()
        prefs.getString("people", null)?.let { raw ->
            val array = JSONArray(raw)
            for (i in 0 until array.length()) {
                val item = array.getJSONObject(i)
                people += Person(
                    id = item.getString("id"),
                    name = item.getString("name"),
                    muted = item.optBoolean("muted"),
                    banned = item.optBoolean("banned"),
                )
            }
        }
        prefs.getString("rooms", null)?.let { raw ->
            val array = JSONArray(raw)
            for (i in 0 until array.length()) {
                val item = array.getJSONObject(i)
                val members = item.optJSONArray("memberIds") ?: JSONArray()
                rooms += Room(
                    id = item.getString("id"),
                    name = item.getString("name"),
                    description = item.optString("description"),
                    kind = item.getString("kind"),
                    announcement = item.optString("announcement"),
                    archived = item.optBoolean("archived"),
                    memberIds = List(members.length()) { members.getString(it) },
                )
            }
        }
        prefs.getString("messages", null)?.let { raw ->
            val array = JSONArray(raw)
            for (i in 0 until array.length()) {
                val item = array.getJSONObject(i)
                messages += ChatMessage(
                    id = item.getString("id"),
                    roomId = item.getString("roomId"),
                    authorId = item.getString("authorId"),
                    authorName = item.getString("authorName"),
                    body = item.optString("body"),
                    createdAt = item.getLong("createdAt"),
                    deleted = item.optBoolean("deleted"),
                )
            }
        }
    }

    private fun readSettings(): AppSettings {
        val raw = prefs.getString("settings", null) ?: return AppSettings()
        val item = JSONObject(raw)
        return AppSettings(
            siteName = item.optString("siteName", "Mehfil"),
            announcement = item.optString("announcement", "Welcome to Mehfil. Be respectful."),
            adsEnabled = item.optBoolean("adsEnabled", true),
            allowRooms = item.optBoolean("allowRooms", true),
            allowDms = item.optBoolean("allowDms", true),
        )
    }

    private fun save() {
        val peopleJson = JSONArray()
        people.forEach {
            peopleJson.put(
                JSONObject()
                    .put("id", it.id)
                    .put("name", it.name)
                    .put("muted", it.muted)
                    .put("banned", it.banned),
            )
        }
        val roomsJson = JSONArray()
        rooms.forEach { room ->
            roomsJson.put(
                JSONObject()
                    .put("id", room.id)
                    .put("name", room.name)
                    .put("description", room.description)
                    .put("kind", room.kind)
                    .put("announcement", room.announcement)
                    .put("archived", room.archived)
                    .put("memberIds", JSONArray(room.memberIds)),
            )
        }
        val messagesJson = JSONArray()
        messages.forEach {
            messagesJson.put(
                JSONObject()
                    .put("id", it.id)
                    .put("roomId", it.roomId)
                    .put("authorId", it.authorId)
                    .put("authorName", it.authorName)
                    .put("body", it.body)
                    .put("createdAt", it.createdAt)
                    .put("deleted", it.deleted),
            )
        }
        val settingsJson = JSONObject()
            .put("siteName", settings.siteName)
            .put("announcement", settings.announcement)
            .put("adsEnabled", settings.adsEnabled)
            .put("allowRooms", settings.allowRooms)
            .put("allowDms", settings.allowDms)
        prefs.edit()
            .putString("people", peopleJson.toString())
            .putString("rooms", roomsJson.toString())
            .putString("messages", messagesJson.toString())
            .putString("settings", settingsJson.toString())
            .apply()
    }
}

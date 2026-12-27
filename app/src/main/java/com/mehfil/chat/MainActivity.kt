package com.mehfil.chat

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.AdSize
import com.google.android.gms.ads.AdView
import com.google.android.gms.ads.MobileAds

private val Ink = Color(0xFF14110D)
private val Panel = Color(0xFF1B1712)
private val Amber = Color(0xFFFBBF24)
private val Cream = Color(0xFFFFF7E6)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        MobileAds.initialize(this)
        val store = ChatStore(this)
        setContent {
            MaterialTheme(colorScheme = darkColorScheme(primary = Amber, background = Ink, surface = Panel)) {
                Surface(modifier = Modifier.fillMaxSize(), color = Ink) {
                    MehfilApp(store)
                }
            }
        }
    }
}

@Composable
private fun MehfilApp(store: ChatStore) {
    var tick by remember { mutableIntStateOf(0) }
    var screen by remember { mutableStateOf(if (store.myName.isBlank()) "name" else "home") }
    var roomId by remember { mutableStateOf("general") }
    var error by remember { mutableStateOf("") }

    fun refresh() {
        tick += 1
    }

    when (screen) {
        "name" -> NameScreen(
            onSave = { name ->
                if (name.trim().length < 2) {
                    error = "Use at least 2 characters."
                } else {
                    store.setName(name)
                    error = ""
                    screen = "home"
                    refresh()
                }
            },
            error = error,
        )
        "admin" -> AdminScreen(
            store = store,
            tick = tick,
            onBack = { screen = "home" },
            onChanged = { refresh() },
        )
        "chat" -> ChatScreen(
            store = store,
            roomId = roomId,
            tick = tick,
            error = error,
            onBack = { screen = "home" },
            onSend = { text ->
                error = store.send(roomId, text).orEmpty()
                refresh()
            },
            onDelete = { id ->
                store.deleteMessage(id)
                refresh()
            },
        )
        else -> HomeScreen(
            store = store,
            tick = tick,
            onOpenRoom = {
                roomId = it
                error = ""
                screen = "chat"
            },
            onOpenAdmin = { screen = "admin" },
            onCreateRoom = { name ->
                error = store.createRoom(name, "New room").orEmpty()
                refresh()
            },
            onOpenPerson = { personId ->
                val id = store.openDm(personId)
                if (id != null) {
                    roomId = id
                    screen = "chat"
                }
            },
            error = error,
        )
    }
}

@Composable
private fun NameScreen(onSave: (String) -> Unit, error: String) {
    var name by remember { mutableStateOf("") }
    Column(
        modifier = Modifier.fillMaxSize().padding(24.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        Text("Mehfil", color = Amber, fontSize = 32.sp, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(8.dp))
        Text("Choose the name people will see in chat.", color = Cream)
        Spacer(Modifier.height(16.dp))
        OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Your name") }, modifier = Modifier.fillMaxWidth())
        if (error.isNotBlank()) Text(error, color = Color(0xFFFCA5A5), modifier = Modifier.padding(top = 8.dp))
        Spacer(Modifier.height(16.dp))
        Button(onClick = { onSave(name) }, colors = ButtonDefaults.buttonColors(containerColor = Amber, contentColor = Ink)) {
            Text("Start chatting")
        }
    }
}

@Composable
private fun HomeScreen(
    store: ChatStore,
    tick: Int,
    onOpenRoom: (String) -> Unit,
    onOpenAdmin: () -> Unit,
    onCreateRoom: (String) -> Unit,
    onOpenPerson: (String) -> Unit,
    error: String,
) {
    var newRoom by remember { mutableStateOf("") }
    val rooms = remember(tick) { store.visibleRooms() }
    val people = remember(tick) { store.people() }
    Column(Modifier.fillMaxSize().padding(16.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Column {
                Text(store.settings.siteName, color = Amber, fontSize = 26.sp, fontWeight = FontWeight.Bold)
                Text(store.myName, color = Cream.copy(alpha = 0.7f))
            }
            TextButton(onClick = onOpenAdmin) { Text("Manage", color = Amber) }
        }
        Text(store.settings.announcement, color = Cream, modifier = Modifier.padding(vertical = 8.dp))
        if (store.settings.adsEnabled) AdBanner()
        LazyColumn(Modifier.weight(1f)) {
            item { Text("ROOMS", color = Cream.copy(alpha = 0.5f), modifier = Modifier.padding(top = 12.dp, bottom = 6.dp)) }
            items(rooms.filter { it.kind == "public" }) { room ->
                RoomRow(room.name, room.description) { onOpenRoom(room.id) }
            }
            item { Text("DIRECT", color = Cream.copy(alpha = 0.5f), modifier = Modifier.padding(top = 12.dp, bottom = 6.dp)) }
            items(rooms.filter { it.kind == "dm" }) { room ->
                RoomRow(room.name, room.description) { onOpenRoom(room.id) }
            }
            item { Text("PEOPLE", color = Cream.copy(alpha = 0.5f), modifier = Modifier.padding(top = 12.dp, bottom = 6.dp)) }
            items(people) { person ->
                RoomRow(person.name, if (person.muted) "Muted" else "Tap to message") { onOpenPerson(person.id) }
            }
        }
        if (error.isNotBlank()) Text(error, color = Color(0xFFFCA5A5))
        Row(verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(
                value = newRoom,
                onValueChange = { newRoom = it },
                label = { Text("New room") },
                modifier = Modifier.weight(1f),
            )
            Spacer(Modifier.width(8.dp))
            Button(
                onClick = {
                    onCreateRoom(newRoom)
                    newRoom = ""
                },
                colors = ButtonDefaults.buttonColors(containerColor = Amber, contentColor = Ink),
            ) { Text("Add") }
        }
    }
}

@Composable
private fun RoomRow(title: String, subtitle: String, onClick: () -> Unit) {
    Column(
        Modifier
            .fillMaxWidth()
            .padding(vertical = 4.dp)
            .background(Panel, RoundedCornerShape(14.dp))
            .clickable(onClick = onClick)
            .padding(12.dp),
    ) {
        Text(title, color = Cream, fontWeight = FontWeight.SemiBold)
        Text(subtitle, color = Cream.copy(alpha = 0.6f), fontSize = 13.sp)
    }
}

@Composable
private fun ChatScreen(
    store: ChatStore,
    roomId: String,
    tick: Int,
    error: String,
    onBack: () -> Unit,
    onSend: (String) -> Unit,
    onDelete: (String) -> Unit,
) {
    val room = remember(tick, roomId) { store.room(roomId) }
    val messages = remember(tick, roomId) { store.messagesFor(roomId) }
    var draft by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize().padding(16.dp)) {
        TextButton(onClick = onBack) { Text("Back", color = Amber) }
        Text(room?.name ?: "Room", color = Cream, fontSize = 22.sp, fontWeight = FontWeight.Bold)
        if (!room?.announcement.isNullOrBlank()) {
            Text(room?.announcement.orEmpty(), color = Cream.copy(alpha = 0.7f), modifier = Modifier.padding(vertical = 6.dp))
        }
        LazyColumn(Modifier.weight(1f)) {
            if (messages.isEmpty()) {
                item { Text("No messages yet. Say hello.", color = Cream.copy(alpha = 0.6f), modifier = Modifier.padding(top = 24.dp)) }
            }
            items(messages) { message ->
                val mine = message.authorId == store.myId
                Column(
                    Modifier
                        .fillMaxWidth()
                        .padding(vertical = 4.dp),
                    horizontalAlignment = if (mine) Alignment.End else Alignment.Start,
                ) {
                    Column(
                        Modifier
                            .background(if (mine) Amber else Panel, RoundedCornerShape(16.dp))
                            .padding(10.dp),
                    ) {
                        Text(message.authorName, color = if (mine) Ink else Cream.copy(alpha = 0.7f), fontSize = 12.sp)
                        Text(
                            if (message.deleted) "This message was deleted." else message.body,
                            color = if (mine) Ink else Cream,
                        )
                        if (!message.deleted) {
                            Text(
                                "Delete",
                                color = if (mine) Ink else Amber,
                                fontSize = 12.sp,
                                modifier = Modifier.clickable { onDelete(message.id) },
                            )
                        }
                    }
                }
            }
        }
        if (error.isNotBlank()) Text(error, color = Color(0xFFFCA5A5))
        Row(verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(
                value = draft,
                onValueChange = { draft = it },
                label = { Text("Write a message") },
                modifier = Modifier.weight(1f),
            )
            Spacer(Modifier.width(8.dp))
            Button(
                onClick = {
                    onSend(draft)
                    draft = ""
                },
                colors = ButtonDefaults.buttonColors(containerColor = Amber, contentColor = Ink),
            ) { Text("Send") }
        }
    }
}

@Composable
private fun AdminScreen(store: ChatStore, tick: Int, onBack: () -> Unit, onChanged: () -> Unit) {
    var siteName by remember(tick) { mutableStateOf(store.settings.siteName) }
    var announcement by remember(tick) { mutableStateOf(store.settings.announcement) }
    var ads by remember(tick) { mutableStateOf(store.settings.adsEnabled) }
    var roomsOn by remember(tick) { mutableStateOf(store.settings.allowRooms) }
    var dmsOn by remember(tick) { mutableStateOf(store.settings.allowDms) }
    val rooms = remember(tick) { store.allRooms() }
    val people = remember(tick) { store.allPeople() }
    LazyColumn(Modifier.fillMaxSize().padding(16.dp)) {
        item {
            TextButton(onClick = onBack) { Text("Back", color = Amber) }
            Text("Manage", color = Amber, fontSize = 26.sp, fontWeight = FontWeight.Bold)
            Text("Rooms, people, and ads on this phone.", color = Cream.copy(alpha = 0.7f))
            Spacer(Modifier.height(12.dp))
            OutlinedTextField(siteName, { siteName = it }, label = { Text("App name") }, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(8.dp))
            OutlinedTextField(announcement, { announcement = it }, label = { Text("Announcement") }, modifier = Modifier.fillMaxWidth())
            SettingSwitch("Show ads", ads) { ads = it }
            SettingSwitch("Allow new rooms", roomsOn) { roomsOn = it }
            SettingSwitch("Allow direct messages", dmsOn) { dmsOn = it }
            Button(
                onClick = {
                    store.updateSettings(
                        store.settings.copy(
                            siteName = siteName.ifBlank { "Mehfil" },
                            announcement = announcement,
                            adsEnabled = ads,
                            allowRooms = roomsOn,
                            allowDms = dmsOn,
                        ),
                    )
                    onChanged()
                },
                colors = ButtonDefaults.buttonColors(containerColor = Amber, contentColor = Ink),
            ) { Text("Save settings") }
            Spacer(Modifier.height(16.dp))
            Text("Rooms", color = Cream, fontWeight = FontWeight.Bold)
        }
        items(rooms) { room ->
            Column(Modifier.fillMaxWidth().padding(vertical = 6.dp).background(Panel, RoundedCornerShape(12.dp)).padding(12.dp)) {
                Text(room.name + if (room.archived) " (archived)" else "", color = Cream)
                Row {
                    TextButton(onClick = {
                        store.updateRoom(room.id, archived = !room.archived)
                        onChanged()
                    }) { Text(if (room.archived) "Restore" else "Archive", color = Amber) }
                }
            }
        }
        item {
            Spacer(Modifier.height(12.dp))
            Text("People", color = Cream, fontWeight = FontWeight.Bold)
        }
        items(people) { person ->
            Column(Modifier.fillMaxWidth().padding(vertical = 6.dp).background(Panel, RoundedCornerShape(12.dp)).padding(12.dp)) {
                Text(person.name, color = Cream)
                Row {
                    TextButton(onClick = {
                        store.updatePerson(person.id, muted = !person.muted)
                        onChanged()
                    }) { Text(if (person.muted) "Unmute" else "Mute", color = Amber) }
                    TextButton(onClick = {
                        store.updatePerson(person.id, banned = !person.banned)
                        onChanged()
                    }) { Text(if (person.banned) "Unban" else "Ban", color = Amber) }
                }
            }
        }
    }
}

@Composable
private fun SettingSwitch(label: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(
        Modifier.fillMaxWidth().padding(vertical = 6.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(label, color = Cream)
        Switch(checked = checked, onCheckedChange = onChange)
    }
}

@Composable
private fun AdBanner() {
    val context = LocalContext.current
    Column(
        Modifier
            .fillMaxWidth()
            .padding(vertical = 8.dp)
            .background(Panel, RoundedCornerShape(12.dp))
            .padding(8.dp),
    ) {
        Text("TEST AD", color = Amber, fontSize = 11.sp, fontWeight = FontWeight.Bold)
        AndroidView(
            modifier = Modifier.fillMaxWidth().height(60.dp),
            factory = {
                AdView(context).apply {
                    setAdSize(AdSize.BANNER)
                    adUnitId = "ca-app-pub-3940256099942544/6300978111"
                    loadAd(AdRequest.Builder().build())
                }
            },
        )
    }
}

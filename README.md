# Mehfil

Mehfil is an Android chat app written in Kotlin. People pick a name, join rooms, send messages, and manage rooms, people, and ads from the Manage screen.

This first version saves chat on the phone. Google test ads show until a real AdMob account is connected. Node.js is not required.

## Open on Windows

1. Install [Android Studio](https://developer.android.com/studio).
2. Open the `sync-core` folder.
3. Let Gradle sync finish.
4. Start an emulator or plug in a phone, then press Run.

## Build from the command line

```bash
./gradlew assembleDebug
```

The debug APK is written to `app/build/outputs/apk/debug/app-debug.apk`.

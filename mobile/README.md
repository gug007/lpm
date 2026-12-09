# lpm Link

The phone companion to lpm: pairs with lpm on a Mac (or a Linux host) and mirrors
its projects, services, terminals and agents. Every command still runs on the Mac;
the phone is a display and input client.

```
mobile/
├── PROTOCOL.md     # the wire contract both apps implement (matches remote.rs)
├── shared/web/     # xterm.js terminal + markdown + diagram pages, bundled by both apps' WebViews
│                   # (diagram/diagram.js is built: `npm run build:phone-diagram` in desktop/frontend)
├── shared/demo/    # Demo Mode sample files (images) both apps ship
├── ios/            # iOS app (SwiftUI) — the reference; see ios/README.md
├── android/        # Android app (Kotlin, Jetpack Compose) — see android/PORTING.md
│                   # (android/wear: lpm Link on Wear OS, fed by the phone app)
└── parity/         # side-by-side tests: one set of Maestro flows on both apps
```

| | Build | Run |
|---|---|---|
| iOS | `mobile/ios/open.sh` (opens Xcode, runs on your iPhone) | `mobile/ios/run.sh` (physical iPhone, no Xcode) |
| Android | `cd mobile/android && ./gradlew assembleDebug` | `mobile/android/run.sh` (device or emulator) |
| Wear OS | `cd mobile/android && ./gradlew :wear:assembleDebug` | `adb -s <watch> install wear/build/outputs/apk/debug/wear-debug.apk` on a watch paired with a phone running the Android app |
| Both, compared | `node mobile/parity/parity.js all --open` | iPhone simulator + Android emulator, report with paired screenshots |

`node mobile/parity/parity.js doctor` checks the whole toolchain.

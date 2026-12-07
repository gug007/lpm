import AppIntents

/// What Siri, Spotlight, the Shortcuts app and the Action button offer without
/// any setup.
struct LpmShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: WhatNeedsMeIntent(), phrases: [
            "What needs me in \(.applicationName)",
            "What's waiting in \(.applicationName)",
            "Check my agents in \(.applicationName)",
        ], shortTitle: "What Needs Me", systemImageName: "bell")
        AppShortcut(intent: TalkToLpmIntent(), phrases: [
            "Talk to \(.applicationName)",
            "Tell \(.applicationName) what to do",
        ], shortTitle: "Talk", systemImageName: "waveform")
        AppShortcut(intent: OpenLpmProjectIntent(), phrases: [
            "Open \(\.$project) in \(.applicationName)",
            "Open a project in \(.applicationName)",
        ], shortTitle: "Open Project", systemImageName: "folder")
        AppShortcut(intent: KeepMacAwakeIntent(), phrases: [
            "Keep my Mac awake with \(.applicationName)",
            "Keep my computer awake with \(.applicationName)",
        ], shortTitle: "Keep Mac Awake", systemImageName: "cup.and.saucer.fill")
        AppShortcut(intent: LetMacSleepIntent(), phrases: [
            "Let my Mac sleep with \(.applicationName)",
            "Let my computer sleep with \(.applicationName)",
        ], shortTitle: "Let Mac Sleep", systemImageName: "moon")
    }
}

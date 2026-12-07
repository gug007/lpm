import SwiftUI

struct SettingsSheet: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(AppModel.self) private var model
    @AppStorage(AppearanceMode.storageKey) private var appearanceRaw = AppearanceMode.system.rawValue
    @State private var tailscale = BuiltInTailscale.shared
    @State private var feedback = false

    private var tailscaleSummary: String {
        guard tailscale.enabled else { return "Off" }
        switch tailscale.status.state {
        case "running": return "Connected"
        case "needsLogin": return "Sign in"
        case "needsApproval": return "Waiting"
        case "error", "stopped": return "Problem"
        default: return "Connecting…"
        }
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    NavigationLink {
                        TailnetSettingsView()
                    } label: {
                        LabeledContent {
                            Text(tailscaleSummary)
                        } label: {
                            Label("Built-in Tailscale", systemImage: "network")
                        }
                    }
                } header: {
                    Text("Away from home")
                } footer: {
                    Text("Reach your \(model.link.noun) over cellular or any network, no Tailscale app needed.")
                }

                Section("Appearance") {
                    Picker("Theme", selection: $appearanceRaw) {
                        ForEach(AppearanceMode.allCases) { mode in
                            Label(mode.label, systemImage: mode.systemImage).tag(mode.rawValue)
                        }
                    }
                }

                Section {
                    TerminalSettingsControls()
                    NavigationLink("Edit Keys") { KeyBarEditor() }
                } header: {
                    Text("Terminal")
                } footer: {
                    Text("Font size, color scheme and keys for the built-in terminal.")
                }

                Section {
                    NavigationLink {
                        SpeechSettingsView()
                    } label: {
                        Label("Read aloud", systemImage: "speaker.wave.2")
                    }
                    NavigationLink {
                        NotificationSettingsView()
                    } label: {
                        Label("Notifications", systemImage: "bell.badge")
                    }
                }

                SecuritySection()

                Section {
                    Button("Show Tips Again") { TipsStore.shared.reset() }
                        .disabled(!TipsStore.shared.anyClosed)
                } header: {
                    Text("Tips")
                } footer: {
                    Text("Tips you closed come back where they apply.")
                }

                HelpSection { feedback = true }

                Section {
                    Link(destination: URL(string: "https://lpm.cx/privacy")!) {
                        Label("Privacy Policy", systemImage: "lock.shield")
                    }
                }
            }
            .navigationTitle("Settings")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                        .fontWeight(.semibold)
                }
            }
        }
        // On the sheet's root, not in the Form: a sheet presented from a list row goes
        // when the row does, and takes Settings with it.
        .sheet(isPresented: $feedback) {
            FeedbackSheet().environment(model)
        }
    }
}

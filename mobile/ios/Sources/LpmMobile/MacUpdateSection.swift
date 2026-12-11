import SwiftUI

/// The lpm a Mac runs, in its connection details, and the update to a newer one
/// — still offered here after the bar over the projects list was closed.
struct MacUpdateSection: View {
    @Environment(AppModel.self) private var model

    private var store: MacUpdateStore { model.macUpdate }

    var body: some View {
        if let version = store.version {
            Section {
                LabeledContent("Version", value: version)
                status
                if let error = store.error, store.state == nil {
                    Text(error)
                        .font(.footnote)
                        .foregroundStyle(.red)
                }
            } header: {
                Text("lpm")
            } footer: {
                if store.canUpdate {
                    Text(footer)
                }
            }
        }
    }

    /// Whether now is a good time to update, while there is one to offer.
    private var footer: String {
        let keepGoing = "Updating restarts lpm there. Agents and running services keep going."
        if store.offering, let impact = store.verdictImpact {
            let line = impact.line
            return line.isEmpty ? keepGoing : line
        }
        return store.keepsAgents
            ? keepGoing
            : "Updating restarts lpm there, which stops agents mid-task. Running services keep going."
    }

    @ViewBuilder
    private var status: some View {
        switch store.state {
        case nil:
            if let scheduled = store.scheduled {
                HStack(spacing: 12) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Installs when done")
                        Text(scheduled.waitingLine)
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                    Spacer()
                    Button("Cancel") { store.unschedule() }
                        .buttonStyle(.borderless)
                }
            } else if let newer = store.newer, store.canInstall {
                MacUpdateButton {
                    Label("Update to \(newer)", systemImage: "arrow.down.circle")
                }
            } else if store.canUpdate {
                LabeledContent("Status", value: "Up to date")
            }
        case .updated(let release)?:
            LabeledContent("Status") {
                Label("Updated to \(release)", systemImage: "checkmark.circle.fill")
                    .foregroundStyle(.green)
            }
        case let state?:
            HStack(spacing: 12) {
                ProgressView().controlSize(.small)
                Text(progressText(state))
                    .monospacedDigit()
                Spacer()
                if state.cancellable {
                    Button("Cancel") { store.cancel() }
                        .disabled(store.cancelling)
                }
            }
        }
    }

    private func progressText(_ state: MacUpdateStore.State) -> String {
        if store.cancelling { return "Cancelling…" }
        switch state {
        case .checking: return "Checking…"
        case .downloading(let percent): return percent >= 0 ? "Downloading · \(percent)%" : "Downloading…"
        case .installing: return "Installing…"
        case .restarting: return "Restarting lpm…"
        case .updated: return ""
        }
    }
}

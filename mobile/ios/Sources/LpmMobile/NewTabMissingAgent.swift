import SwiftUI

/// In the New Tab sheet: the picked agent isn't on the Mac, and the command that puts it
/// there. Asks again while it shows, so Open turns on once the agent is there.
struct NewTabMissingAgent: View {
    @Environment(\.scenePhase) private var scenePhase
    let agent: String
    let install: String?
    let computer: String
    let onInstall: () -> Void
    let onCheck: () -> Void

    var body: some View {
        Section {
            VStack(alignment: .leading, spacing: 6) {
                Label {
                    Text(Self.words(agent, install: install, on: computer))
                } icon: {
                    Image(systemName: "exclamationmark.triangle").foregroundStyle(.orange)
                }
                if let install {
                    Text(install)
                        .font(.system(.caption, design: .monospaced))
                        .foregroundStyle(.secondary)
                }
            }
            .accessibilityElement(children: .combine)
            .task(id: scenePhase) {
                guard scenePhase == .active else { return }
                while (try? await Task.sleep(for: .seconds(3))) != nil { onCheck() }
            }
            if install != nil { Button("Install", action: onInstall) }
        }
    }

    static func words(_ agent: String, install: String?, on computer: String) -> String {
        let gone = "\(agent) isn't installed on \(computer)"
        return install == nil ? "\(gone). Installing it takes Node.js, which isn't there either." : gone
    }
}

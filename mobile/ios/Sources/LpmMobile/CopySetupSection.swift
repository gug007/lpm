import SwiftUI

/// Over the tabs of a copy whose install or setup script still runs on the Mac: what
/// that is, for how long, what it prints, and Stop.
struct CopySetupSection: View {
    @Environment(AppModel.self) private var model
    let project: Project
    /// Held by the screen, so the output stays up when the setup ends and this goes.
    @Binding var showsOutput: Bool

    var body: some View {
        if let setup = project.setup {
            let stopping = model.copyWork.stopping.contains(project.name)
            Section {
                HStack(alignment: .firstTextBaseline, spacing: 10) {
                    ProgressView().controlSize(.small)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Setting up this copy")
                        Text(setup.command)
                            .font(.footnote.monospaced())
                            .foregroundStyle(.secondary)
                            .lineLimit(2)
                            .truncationMode(.tail)
                    }
                    Spacer(minLength: 8)
                    ElapsedText(since: setup.startedAt, until: nil, precise: true)
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }
                if model.copyWork.canReadSetup {
                    Button("Show Output") { showsOutput = true }
                    Button(stopping ? "Stopping…" : "Stop", role: .destructive) { model.copyWork.stop(project.name) }
                        .disabled(stopping)
                }
            } footer: {
                Text("Its services can start once this is done.")
            }
        }
    }
}

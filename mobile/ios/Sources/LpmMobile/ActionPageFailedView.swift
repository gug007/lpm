import SwiftUI

/// In place of a mini app's page that couldn't be made: what it's made from, what
/// went wrong, and the ways on: an agent in a new tab, another try, a copy.
struct ActionPageFailedView: View {
    @Environment(AppModel.self) private var model
    let project: String
    /// The mini app's title.
    let name: String
    let failure: ActionPageFailure
    let onRetry: () -> Void
    /// Where the tab a fix opened goes; nil when nothing here can show it.
    let onSpawned: ((TerminalInfo) -> Void)?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Image(systemName: "exclamationmark.circle").foregroundStyle(.red)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("\(name) couldn't load").font(.headline)
                        if failure.command {
                            Text("Its command \(failure.ended)").font(.subheadline).foregroundStyle(.secondary)
                        }
                    }
                }
                .accessibilityElement(children: .combine)
                VStack(alignment: .leading, spacing: 6) {
                    if !failure.source.isEmpty { Text(failure.line).foregroundStyle(.secondary) }
                    Text(failure.said.isEmpty ? "No error printed" : failure.said)
                        .foregroundStyle(failure.said.isEmpty ? .secondary : .primary)
                }
                .font(.system(.footnote, design: .monospaced))
                .textSelection(.enabled)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(14)
                .panelBackground()
                if let onSpawned, model.canLaunchAgents {
                    AutomationFixRows(project: project, detail: "Opens a new tab with this error",
                                      prompt: { ActionPagePrompts.failed(name, failure) }, onSpawned: onSpawned)
                }
                VStack(spacing: 0) {
                    Button(action: onRetry) {
                        Label { Text("Try again") } icon: { Image(systemName: "arrow.clockwise").frame(width: 20) }
                            .panelRowFrame(true)
                    }
                    PanelCopyRow(title: "Copy error", text: report)
                        .overlay(alignment: .top) { PanelRowDivider() }
                }
                .panelBackground()
            }
            .padding(16)
        }
    }

    private var report: String {
        [failure.source.isEmpty ? "" : failure.line, failure.said].filter { !$0.isEmpty }.joined(separator: "\n")
    }
}

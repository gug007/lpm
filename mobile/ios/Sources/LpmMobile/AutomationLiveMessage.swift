import SwiftUI

/// A message the agent is still answering, at the end of its conversation: how long
/// it has been at it, and what it has said so far.
struct AutomationReplyUnderWay: View {
    let text: String
    let here: AutomationRunHere
    let live: String

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if !text.isEmpty { AutomationMessageBubble(text: text) }
            if here.run == nil {
                HStack(spacing: 8) {
                    ProgressView().controlSize(.small)
                    Text(live.isEmpty ? "Waiting for reply…" : "Replying…")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            } else {
                AutomationRunLine(here: here)
            }
            if !live.isEmpty { AutomationLiveMessage(text: live) }
        }
    }
}

/// What a running agent has said so far, read like its finished messages: its
/// words in full, and each burst of tool calls folded onto one line.
struct AutomationLiveMessage: View {
    let text: String

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            ForEach(Array(automationLiveParts(text).enumerated()), id: \.offset) { _, part in
                switch part {
                case .text(let said):
                    MarkdownText(said)
                case .steps(let names):
                    Text("→ " + automationStepsLabel(names) + (names.count > 1 ? " · \(names.count) steps" : ""))
                        .font(.system(.caption, design: .monospaced))
                        .foregroundStyle(.secondary)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 3)
                        .overlay(RoundedRectangle(cornerRadius: 6, style: .continuous)
                            .stroke(Color(.separator)))
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// The run still going, on its own page: everything it has said so far.
struct AutomationLiveRunBody: View {
    let here: AutomationRunHere
    let runKind: String
    let live: String

    private var note: String? {
        if here.stopping { return automationStoppingNote(here, runKind: runKind) }
        return automationRunPlaceText(here)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if let started = automationRunStartText(here) {
                Text(started).font(.caption).foregroundStyle(.secondary)
            }
            if here.run != nil { AutomationRunLine(here: here, note: note) }
            if runKind == "cmd", let printed = automationCommandLog(live) {
                AutomationCommandBox(text: printed)
            } else if runKind != "cmd", !live.isEmpty {
                AutomationLiveMessage(text: live)
            } else if here.run == nil {
                HStack(spacing: 8) {
                    ProgressView().controlSize(.small)
                    Text("Nothing said yet — it's starting.")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }
            } else if !here.stopping {
                Text("Nothing said yet — it's starting.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }
        }
    }
}

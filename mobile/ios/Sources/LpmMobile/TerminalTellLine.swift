import SwiftUI

/// On a plain terminal's title while the Mac will tell when its command ends: a
/// bell, the command, and how long it has been at it.
struct TerminalTellLine: View {
    let run: TerminalRun

    var body: some View {
        HStack(spacing: 3) {
            Image(systemName: "bell.fill")
                .accessibilityLabel("Tells you when it finishes")
            if !run.name.isEmpty { Text(run.startedAt == nil ? run.name : "\(run.name) ·") }
            if let since = run.startedAt { ElapsedText(since: since, until: nil, precise: true) }
        }
        .font(BarTitleLine.font)
        .foregroundStyle(.secondary)
        .lineLimit(1)
    }
}

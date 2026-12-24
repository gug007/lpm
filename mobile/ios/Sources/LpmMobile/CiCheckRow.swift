import SwiftUI

/// One check in the CI sheet: its state, its time against the usual one, and a bar
/// while it runs.
struct CiCheckRow: View {
    let check: CiCheck
    /// Names its workflow too, in a list with more than one.
    let showsWorkflow: Bool
    /// Whether its log shows; nil for a check with no log to show.
    let logOpen: Bool?

    var body: some View {
        if check.state == .pending, check.time.startedAt != nil {
            TimelineView(.periodic(from: .now, by: 1)) { row(now: $0.date) }
        } else {
            row(now: .now)
        }
    }

    private func row(now: Date) -> some View {
        HStack(spacing: 10) {
            CiStateIcon(state: check.state).frame(width: 18)
            VStack(alignment: .leading, spacing: 4) {
                HStack(spacing: 8) {
                    Text(check.name).lineLimit(1).foregroundStyle(.primary)
                    Spacer(minLength: 0)
                    Text(check.detail(now: now))
                        .font(.caption.monospacedDigit())
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                        .layoutPriority(1)
                }
                if showsWorkflow, !check.workflow.isEmpty {
                    Text(check.workflow).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                }
                if let progress = check.time.progress(check.state, now: now) {
                    ProgressView(value: progress).tint(.orange).accessibilityHidden(true)
                }
            }
            if let logOpen {
                Image(systemName: "chevron.down")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.secondary)
                    .rotationEffect(.degrees(logOpen ? 0 : -90))
            }
        }
    }
}

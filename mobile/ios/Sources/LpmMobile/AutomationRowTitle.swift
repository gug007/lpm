import SwiftUI

/// An automation's name, then where it runs and whether it lives in the repo. The
/// name is what people look for, so when they don't all fit on a line the rest goes
/// under it, and a name too long for a line of its own takes two.
struct AutomationRowTitle: View {
    let job: AutomationJob
    let scope: String

    private var off: Bool { job.valid && !job.enabled }
    private var inRepo: Bool { job.source == "repo" }

    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 6) {
                name.lineLimit(1)
                tags
            }
            VStack(alignment: .leading, spacing: 4) {
                name.lineLimit(2)
                if !scope.isEmpty || inRepo {
                    HStack(spacing: 6) { tags }
                }
            }
        }
    }

    private var name: some View {
        Text(job.displayName)
            .font(.body.weight(job.unread > 0 ? .semibold : .medium))
            .foregroundStyle(off ? Color.secondary : Color.primary)
    }

    @ViewBuilder private var tags: some View {
        if !scope.isEmpty {
            Text(scope)
                .font(.caption2.weight(.medium))
                .foregroundStyle(.secondary)
                .lineLimit(1)
                .truncationMode(.middle)
                .padding(.horizontal, 6)
                .padding(.vertical, 2)
                .background(Color.secondary.opacity(0.14), in: Capsule())
        }
        if inRepo {
            Text("in repo")
                .font(.caption2)
                .foregroundStyle(.tertiary)
                .lineLimit(1)
                .layoutPriority(1)
        }
    }
}

import SwiftUI

/// A branch in a list to pick from: a checkmark on the one picked, its name over how
/// long ago it was committed to, and the remote's name on a remote-only branch (a
/// spinner while it's `busy`).
struct GitBranchRow: View {
    let branch: GitBranch
    let checked: Bool
    var busy = false

    private static let isoFormatter = ISO8601DateFormatter()
    private static let relativeFormatter = RelativeDateTimeFormatter()

    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: checked ? "checkmark.circle.fill" : "circle")
                .font(.system(size: 18))
                .foregroundStyle(checked ? Color.accentColor : Color.secondary)
                .accessibilityHidden(true)

            VStack(alignment: .leading, spacing: 2) {
                Text(branch.name)
                    .font(.system(size: 15))
                    .foregroundStyle(.primary)
                    .lineLimit(1)
                    .truncationMode(.middle)
                if let subtitle {
                    Text(subtitle)
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }

            Spacer(minLength: 8)

            if busy {
                ProgressView().controlSize(.small)
            } else if branch.isRemote {
                Text(branch.remote)
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(.secondary)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 3)
                    .background(Color(.tertiarySystemFill), in: Capsule())
            }
        }
        .contentShape(Rectangle())
    }

    /// A relative "2 days ago" subtitle from the branch's commit date. The server
    /// may send a unix timestamp or an ISO date; anything unparseable is shown raw.
    private var subtitle: String? {
        let raw = branch.committerDate.trimmingCharacters(in: .whitespaces)
        guard !raw.isEmpty else { return nil }
        let date: Date?
        if let seconds = TimeInterval(raw) {
            date = Date(timeIntervalSince1970: seconds)
        } else {
            date = Self.isoFormatter.date(from: raw)
        }
        guard let date else { return raw }
        return Self.relativeFormatter.localizedString(for: date, relativeTo: Date())
    }
}

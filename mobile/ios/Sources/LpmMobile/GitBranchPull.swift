import SwiftUI

/// The pull request made from a branch (`gitBranchPulls`).
struct GitBranchPull: Equatable, ForgeRef {
    let branch: String
    let number: Int
    let url: String
    let title: String
    let isDraft: Bool
    /// OPEN, MERGED or CLOSED.
    let state: String
    /// The branch's other pull requests, newest first.
    let others: [Int]

    var isGitLab: Bool { url.contains("/-/merge_requests/") }

    init?(_ o: [String: Any]) {
        guard let branch = o["branch"] as? String, let number = o["number"] as? Int else { return nil }
        self.branch = branch
        self.number = number
        url = o["url"] as? String ?? ""
        title = o["title"] as? String ?? ""
        isDraft = o["isDraft"] as? Bool ?? false
        state = o["state"] as? String ?? ""
        others = o["others"] as? [Int] ?? []
    }

    var stateLabel: String {
        switch state {
        case "MERGED": "Merged"
        case "CLOSED": "Closed"
        default: isDraft ? "Draft" : "Open"
        }
    }

    var symbol: String { state == "MERGED" ? "arrow.triangle.merge" : "arrow.triangle.pull" }

    var tint: Color {
        switch state {
        case "MERGED": .purple
        case "CLOSED": .red
        default: isDraft ? .secondary : .green
        }
    }

    /// "Open pull request #42: Two-step checkout flow (also #31)".
    var spoken: String {
        let also = others.map { isGitLab ? "!\($0)" : "#\($0)" }.joined(separator: ", ")
        return "\(stateLabel) \(noun) \(ref): \(title)" + (also.isEmpty ? "" : " (also \(also))")
    }
}

/// A branch row's pull request: its number, in its state's color. Opens it.
struct GitBranchPullPill: View {
    @Environment(\.openURL) private var openURL
    let pull: GitBranchPull

    var body: some View {
        Button {
            if let url = URL(string: pull.url) { openURL(url) }
        } label: {
            HStack(spacing: 4) {
                Image(systemName: pull.symbol)
                    .foregroundStyle(pull.tint)
                Text(pull.ref)
                    .foregroundStyle(.secondary)
                    .monospacedDigit()
            }
            .font(.caption.weight(.semibold))
            .padding(.horizontal, 9)
            .padding(.vertical, 6)
            .background(Color(.tertiarySystemFill), in: Capsule())
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(pull.spoken)
        .accessibilityHint("Opens it on \(pull.site)")
        .accessibilityAddTraits(.isLink)
    }
}

import SwiftUI

/// Changes with nothing uncommitted: the other scopes that still have files to read,
/// and the branch's pull request.
struct NothingUncommitted: View {
    /// How many files a scope has, once known.
    let files: (ReviewScope) -> Int?
    let onShow: (ReviewScope) -> Void
    /// Nil on a Mac without the GitHub CLI.
    let onCreatePr: (() -> Void)?

    var body: some View {
        let others = Self.others(files)
        ContentUnavailableView {
            Label("No uncommitted changes", systemImage: "checkmark.circle")
        } description: {
            Text(Self.message(others: others.count))
        } actions: {
            if !others.isEmpty {
                HStack(spacing: 8) {
                    ForEach(others, id: \.scope) { other in
                        Button { onShow(other.scope) } label: {
                            Text(other.scope.label) + Text(" \(other.files)").foregroundStyle(.secondary)
                        }
                        .accessibilityLabel("\(other.scope.label), \(other.files == 1 ? "1 file" : "\(other.files) files")")
                    }
                }
            }
            if let onCreatePr {
                Button(action: onCreatePr) {
                    Label("Create Pull Request", systemImage: "arrow.triangle.pull")
                }
            }
        }
        .buttonStyle(.bordered)
        .buttonBorderShape(.capsule)
    }

    static func others(_ files: (ReviewScope) -> Int?) -> [(scope: ReviewScope, files: Int)] {
        [ReviewScope.turn, .branch].compactMap { scope in
            files(scope).flatMap { $0 > 0 ? (scope, $0) : nil }
        }
    }

    static func message(others: Int) -> String {
        "Everything here is committed." + (others > 0 ? " You can still review:" : "")
    }
}

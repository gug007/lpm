import SwiftUI

/// The branches a new worktree can start from, opened from an issue's Start sheet.
struct StartFromList: View {
    let start: WorktreeStart
    @Binding var from: GitBranch?

    @Environment(\.dismiss) private var dismiss
    @State private var query = ""

    private var shown: [GitBranch] {
        let trimmed = query.trimmingCharacters(in: .whitespaces)
        return start.choices.filter { trimmed.isEmpty || $0.name.localizedCaseInsensitiveContains(trimmed) }
    }

    var body: some View {
        List(shown) { branch in
            let picked = start.isPicked(branch, from: from)
            Button {
                from = start.from(branch)
                dismiss()
            } label: {
                GitBranchRow(branch: branch, checked: picked)
            }
            .buttonStyle(.plain)
            .accessibilityAddTraits(picked ? .isSelected : [])
        }
        .overlay {
            if shown.isEmpty { ContentUnavailableView.search(text: query) }
        }
        .navigationTitle("Start from")
        .navigationBarTitleDisplayMode(.inline)
        .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Search branches")
    }
}

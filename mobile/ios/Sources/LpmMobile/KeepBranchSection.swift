import SwiftUI

/// Removing a worktree's folder without the branch lpm made for it.
struct KeepBranchSection: View {
    let only: OnlyHere
    /// What the project it was made from is called.
    let keeper: String
    @Binding var keeps: Bool

    var body: some View {
        Section {
            Toggle(isOn: $keeps) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Keep its branch")
                    Text(only.branch ?? "")
                        .font(.footnote.monospaced())
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                        .truncationMode(.middle)
                }
            }
        } footer: {
            Text(CopyRemoval.branchNote(only, keeper: keeper, keeps: keeps))
        }
    }
}

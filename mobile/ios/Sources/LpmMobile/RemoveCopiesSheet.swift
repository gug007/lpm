import SwiftUI

/// What goes with the copies about to be removed. Remove waits until the Mac has
/// looked, and each of several copies can be left out.
struct RemoveCopiesSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let copies: [Project]
    var merged = false
    var onRemoved: @MainActor () -> Void = {}

    @State private var check = CopiesCheck()
    @State private var spared: Set<String> = []
    /// Nil until it's chosen here.
    @State private var branchChoice: Bool?
    @State private var reviewing = false

    private var ticked: [Project] { copies.filter { !spared.contains($0.name) } }

    private func live(_ copy: Project) -> Project { model.projects.first { $0.name == copy.name } ?? copy }

    private func going(_ copy: Project, keepsBranch: Bool = false) -> CopyRemoval.Going {
        model.going(live(copy), pullRequest: check.pullRequests[copy.name], isChecked: check.isDone,
                    merged: merged, keepsBranch: keepsBranch)
    }

    /// The branch that can stay: a lone worktree's, on a Mac that can leave it.
    private var branch: OnlyHere? {
        guard copies.count == 1, let copy = copies.first else { return nil }
        return model.git.snapshots[copy.name]?.onlyHere.flatMap { $0.branch == nil ? nil : $0 }
    }

    private var keepsBranch: Bool {
        guard branch != nil, let copy = copies.first else { return false }
        return branchChoice ?? CopyRemoval.keepsBranchByItself(going(copy))
    }

    var body: some View {
        NavigationStack {
            List {
                if copies.count == 1, let copy = copies.first {
                    RemoveCopySections(going: going(copy, keepsBranch: keepsBranch)) { reviewing = true }
                    if let branch {
                        KeepBranchSection(only: branch, keeper: model.projectLabel(copy.parentName),
                                          keeps: Binding(get: { keepsBranch }, set: { branchChoice = $0 }))
                    }
                } else {
                    RemoveSeveralSection(copies: copies.map { going($0) }, spared: $spared)
                }
            }
            .listSectionSpacing(.compact)
            .navigationTitle(CopyRemoval.title(max(1, ticked.count)))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button(ticked.count > 1 ? "Remove \(ticked.count)" : "Remove", role: .destructive, action: confirm)
                        .tint(.red)
                        .disabled(check.holds || ticked.isEmpty)
                }
            }
        }
        .presentationDetents([.medium, .large])
        .task { await check.run(copies, in: model) }
        .sheet(isPresented: $reviewing) {
            if let copy = copies.first {
                NavigationStack {
                    GitReviewView(project: live(copy))
                        .toolbar {
                            ToolbarItem(placement: .cancellationAction) { Button("Close") { reviewing = false } }
                        }
                }
                .environment(model)
            }
        }
    }

    private func confirm() {
        Haptics.warning()
        let keeps = keepsBranch
        dismiss()
        withAnimation { model.mergedCopies.remove(ticked, keepsBranch: keeps) }
        onRemoved()
    }
}

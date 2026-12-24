import SwiftUI

/// Asks before copies are removed, naming the work only they have. iOS draws a
/// question's text once, as it opens, so this one opens when the Mac has looked. When
/// that takes a while it opens saying so, and again with the answer.
struct RemoveCopiesQuestion: ViewModifier {
    private static let patience: Duration = .milliseconds(1500)
    /// How long the one before takes to leave the screen.
    private static let leaving: Duration = .milliseconds(600)

    @Environment(AppModel.self) private var model
    @Binding var removing: [Project]
    var merged = false
    let remove: @MainActor ([Project]) -> Void

    @State private var asked: [Project] = []
    @State private var isAsking = false

    func body(content: Content) -> some View {
        content
            .confirmationDialog(CopyRemoval.title(asked.count), isPresented: presented, titleVisibility: .visible) {
                Button("Remove", role: .destructive) {
                    Haptics.warning()
                    close()
                    remove(asked)
                }
                Button("Cancel", role: .cancel) { close() }
            } message: {
                Text(message)
            }
            .task(id: removing.map(\.name)) { await ask() }
    }

    private var presented: Binding<Bool> {
        Binding(get: { isAsking }, set: { if !$0, isAsking { close() } })
    }

    private func close() {
        isAsking = false
        removing = []
    }

    private var message: String {
        let going = asked.map {
            CopyRemoval.Going(project: $0, snapshot: model.git.snapshots[$0.name],
                              checking: isChecking($0), cleanup: model.copyCleanup($0))
        }
        if merged { return CopyRemoval.message(forMerged: going) }
        return going.first.map {
            CopyRemoval.message(for: $0.project, snapshot: $0.snapshot, checking: $0.checking, cleanup: $0.cleanup)
        } ?? ""
    }

    private func ask() async {
        let copies = removing
        guard !copies.isEmpty else { return }
        for copy in copies {
            model.git.load(copy.name)
            model.loadCopyScripts(copy.name)
        }
        await wait(atMost: Self.patience) { !copies.contains { isChecking($0) || isReadingScripts($0) } }
        guard !Task.isCancelled else { return }
        asked = copies
        isAsking = true
        guard copies.contains(where: isChecking) else { return }
        await wait { !copies.contains(where: isChecking) }
        guard !Task.isCancelled else { return }
        isAsking = false
        try? await Task.sleep(for: Self.leaving)
        guard !Task.isCancelled else { return }
        isAsking = true
    }

    private func isChecking(_ copy: Project) -> Bool { model.git.loading.contains(copy.name) }

    private func isReadingScripts(_ copy: Project) -> Bool {
        model.canSetCopyScripts && model.copyScripts[copy.name] == nil
    }

    /// `GitReviewStore.load` gives up by itself, so a wait for it always ends.
    private func wait(atMost limit: Duration? = nil, until done: () -> Bool) async {
        let start = ContinuousClock.now
        while !done(), !Task.isCancelled, limit.map({ start.duration(to: .now) < $0 }) ?? true {
            try? await Task.sleep(for: .milliseconds(50))
        }
    }
}

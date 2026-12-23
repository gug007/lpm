import SwiftUI

/// At the end of the projects list once copies have landed: remove them together,
/// or stop being asked about them.
struct MergedOfferSection: View {
    @Environment(AppModel.self) private var model
    @State private var confirming: [Project] = []

    var body: some View {
        let offered = model.mergedCopies.offered
        if !offered.isEmpty {
            Section {
                VStack(alignment: .leading, spacing: 10) {
                    Text(MergedOffer.text(offered, in: model.projects))
                        .font(.subheadline)
                    HStack(spacing: 10) {
                        Button(MergedOffer.removeLabel(offered.count)) { confirm(offered) }
                            .buttonStyle(.borderedProminent)
                        Button("Not now") { withAnimation { model.mergedCopies.dismiss(offered) } }
                            .buttonStyle(.bordered)
                    }
                    .controlSize(.small)
                }
                .padding(.vertical, 4)
                .confirmationDialog(
                    CopyRemoval.title(confirming.count),
                    isPresented: Binding(get: { !confirming.isEmpty }, set: { if !$0 { confirming = [] } }),
                    titleVisibility: .visible
                ) {
                    Button("Remove", role: .destructive) {
                        Haptics.warning()
                        withAnimation { model.mergedCopies.remove(confirming) }
                        confirming = []
                    }
                    Button("Cancel", role: .cancel) { confirming = [] }
                } message: {
                    Text(CopyRemoval.message(forMerged: confirming.map(going)))
                }
            }
        }
    }

    /// The copies as they are now: work left in one since it was offered is named.
    private func confirm(_ copies: [Project]) {
        confirming = copies
        for copy in copies {
            model.git.load(copy.name)
            model.loadCopyScripts(copy.name)
        }
    }

    private func going(_ copy: Project) -> CopyRemoval.Going {
        CopyRemoval.Going(project: copy, snapshot: model.git.snapshots[copy.name],
                          checking: model.git.loading.contains(copy.name), cleanup: model.copyCleanup(copy))
    }
}

/// Asks which copies have merged while the list is on screen and the Mac is there.
struct MergedCopiesWatch: ViewModifier {
    @Environment(AppModel.self) private var model
    @Environment(\.scenePhase) private var scenePhase

    func body(content: Content) -> some View {
        content.task(id: model.link.isReady && scenePhase == .active) {
            guard model.link.isReady, scenePhase == .active else { return }
            while !Task.isCancelled {
                model.mergedCopies.ask()
                try? await Task.sleep(for: MergedCopiesStore.every)
            }
        }
    }
}

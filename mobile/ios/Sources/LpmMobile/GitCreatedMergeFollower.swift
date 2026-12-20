import SwiftUI

/// Keeps a create sheet's merge sections current: asks about the new pull request
/// every 3 s until GitHub lists its checks, then every 20 s while one runs, and holds
/// on to its merge. Nothing while `url` is empty.
private struct GitCreatedMergeFollower: ViewModifier {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let project: Project
    let url: String
    @Binding var state: CreatedMerge
    let onSpawnedTerminal: ((TerminalInfo) -> Void)?

    /// How long a pull request without checks counts as still being listed.
    private static let listedWithin: TimeInterval = 15

    private var store: GitChecksStore { model.gitChecks }
    private var name: String { project.name }

    func body(content: Content) -> some View {
        content
            .task(id: url) { await follow() }
            .onChange(of: store.merged[name]) { _, new in
                guard let new, state.merged == nil, new.number == pullRequestNumber(url) else { return }
                state.merged = new
                Haptics.success()
            }
            .onDisappear { if !url.isEmpty { store.forgetMerge(name) } }
            .sheet(isPresented: $state.showChecks) {
                GitChecksSheet(project: project, onSpawnedTerminal: opened).environment(model)
            }
    }

    /// The tab a fix opens goes in front of both sheets.
    private var opened: ((TerminalInfo) -> Void)? {
        onSpawnedTerminal.map { open in
            { terminal in
                dismiss()
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { open(terminal) }
            }
        }
    }

    private func follow() async {
        guard !url.isEmpty, store.canMerge else { return }
        store.load(name)
        try? await Task.sleep(nanoseconds: 1_000_000_000)
        let until = Date().addingTimeInterval(Self.listedWithin)
        while !Task.isCancelled, state.merged == nil {
            let verdict = store.checks(name, ofPullRequest: url)?.verdict
            let hurry = verdict == nil && Date() < until
            state.listing = hurry
            if verdict == nil || verdict == .pending { store.load(name) }
            try? await Task.sleep(nanoseconds: (hurry ? 3 : 20) * 1_000_000_000)
        }
    }
}

extension View {
    func followsCreatedMerge(_ state: Binding<CreatedMerge>, project: Project, url: String,
                             onSpawnedTerminal: ((TerminalInfo) -> Void)?) -> some View {
        modifier(GitCreatedMergeFollower(project: project, url: url, state: state,
                                         onSpawnedTerminal: onSpawnedTerminal))
    }
}

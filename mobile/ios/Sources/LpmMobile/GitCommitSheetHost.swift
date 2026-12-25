import SwiftUI

/// The commit sheet over a screen other than Changes, which has its own: it takes the
/// message the Mac drafts, comes back with its panel when a hook stops a commit after it
/// closed, and says what failed meanwhile. The message and the files left out are the
/// ones Changes shows.
private struct GitCommitSheetHost: ViewModifier {
    @Environment(AppModel.self) private var model
    let project: String
    @Binding var isPresented: Bool
    /// False once the screen is past committing: a failure then waits for the one under it.
    let isActive: Bool
    let onSpawnedTerminal: ((TerminalInfo) -> Void)?

    // The draft as it stood when the Mac was asked for a message: a reply that lands
    // after the user typed is dropped, so their text wins.
    @State private var draftAtGenerate: String?
    @State private var autoDraftTried = false

    private var draft: Binding<CommitDraft> {
        Binding(get: { model.git.commitDrafts[project] ?? CommitDraft() },
                set: { model.git.commitDrafts[project] = $0 })
    }

    private var failure: GitOpError? { model.git.opError[project] }

    private var failed: Binding<Bool> {
        Binding(get: { isActive && !isPresented && failure != nil },
                set: { if !$0 { model.git.opError[project] = nil } })
    }

    func body(content: Content) -> some View {
        content
            .onChange(of: model.git.generatingMessage.contains(project)) { _, generating in
                if generating { draftAtGenerate = draft.wrappedValue.message }
            }
            .onChange(of: model.git.generatedMessage[project]) { _, message in
                guard let message else { return }
                model.git.consumeGeneratedMessage(project)
                autoDraftTried = false
                if draft.wrappedValue.message == draftAtGenerate { draft.wrappedValue.take(message) }
                draftAtGenerate = nil
            }
            .onChange(of: model.git.commitTick[project]) { _, _ in
                draftAtGenerate = nil
                autoDraftTried = false
            }
            .onChange(of: model.git.hookFailures[project]) { _, failure in
                if failure != nil, isActive { isPresented = true }
            }
            .alert(failure?.title ?? "", isPresented: failed) {
                GitOpErrorButtons(git: model.git, project: project)
            } message: {
                Text(failure?.message ?? "")
            }
            .sheet(isPresented: $isPresented) {
                GitCommitSheet(project: project, draft: draft, autoDraftTried: $autoDraftTried,
                               onSpawnedTerminal: onSpawnedTerminal)
                    .environment(model)
                    .onAppear { model.git.loadMissingDiffs(project) }
            }
    }
}

extension View {
    func commitSheet(isPresented: Binding<Bool>, project: String, isActive: Bool,
                     onSpawnedTerminal: ((TerminalInfo) -> Void)?) -> some View {
        modifier(GitCommitSheetHost(project: project, isPresented: isPresented, isActive: isActive,
                                    onSpawnedTerminal: onSpawnedTerminal))
    }
}

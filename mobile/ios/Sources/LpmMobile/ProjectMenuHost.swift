import SwiftUI

/// Hosts the project "more" menu on any screen: the toolbar button plus every
/// presentation its items drive (review push, git sheets, discard dialog,
/// action run flow, background-run sheet).
struct ProjectMenuHost: ViewModifier {
    @Environment(AppModel.self) private var model
    let project: Project
    // The terminal whose screen hosts the menu, if any.
    let terminal: TerminalInfo?
    // The screen's hold on the review and the Git sheets, when it opens them itself too.
    let sharedGit: ProjectGitScreens?
    // Find in that terminal, while it's live here.
    let onFind: (() -> Void)?
    // The last command's output in that terminal, to copy.
    var lastOutput: TerminalLastOutput? = nil
    // Undo one of that terminal's agent's turns, where it shows no chat.
    var onUndoTurns: (() -> Void)? = nil
    // What an agent tab's screen shows; nil when there's only its terminal.
    let viewMode: Binding<TerminalViewMode>?
    // The mode that terminal's chat agent is in, while its chat shows it.
    var modeMenu: ConversationModeMenu? = nil
    var modelMenu: ConversationModelMenu? = nil
    // Run a terminal action and switch to the terminal it spawns.
    let onSpawnedTerminal: ((TerminalInfo) -> Void)?

    @State private var ownGit = ProjectGitScreens()
    @State private var showFiles = false
    @State private var showResume = false
    @State private var showMemory = false
    @State private var showCommands = false
    @State private var showNotes = false
    @State private var showAutomations = false
    @State private var showHistory = false
    @State private var reviewersFor: PrKey?
    @State private var showAutoSheet = false
    @State private var confirmingDiscard = false
    @State private var showTerminalSettings = false
    @State private var showingConfig = false
    @State private var showActions = false
    // Action run flow: collect inputs (if any) → confirm (if flagged) → dispatch.
    @State private var gauntlet = ActionRunGauntlet()
    @State private var activeBgRun: BackgroundRunInfo?
    @State private var appAction: Action?
    @State private var isVisible = false
    // Rename flow: the text field's draft, seeded from the current label.
    @State private var renaming = false
    @State private var renameText = ""
    @State private var renamingTab: TabRename?
    @State private var editingAbout = false
    @State private var duplicating = false
    @State private var noteFor: WorkStatusChoice?
    @State private var claudeConsent: ClaudeConsentRequest?

    // Changed-file count for the Review Changes menu item; nil until the snapshot
    // loads (or when the project isn't a git repo).
    private var changedCount: Int? {
        guard let s = model.git.snapshots[project.name], s.isRepo else { return nil }
        return s.files.count
    }
    private var discardPrompt: DiscardPrompt {
        DiscardPrompt(files: model.git.snapshots[project.name]?.files ?? [], project: project.label)
    }
    private var pending: Bool { model.pendingRun[project.name] != nil }
    /// One of the sheets below is up.
    private var covered: Bool {
        let git = sharedGit ?? ownGit
        return git.branch || git.review || git.checks || git.createPr || showAutoSheet || reviewersFor != nil
            || showResume || showActions || showTerminalSettings || showingConfig || editingAbout || duplicating
            || gauntlet.asksInputs || activeBgRun != nil || appAction != nil
    }
    /// Mark the paused agent of the terminal whose screen hosts the menu finished.
    private var finishPaused: (() -> Void)? {
        guard let terminal, model.canFinishPausedAgents,
              let agent = model.agentRow(terminal: terminal.id, project: project.name),
              agent.pause != nil else { return nil }
        return { model.finishPausedAgent(agent, project: project.name) }
    }

    private var finished: ProjectAgentRow? {
        terminal.flatMap { model.finishedAgent(terminal: $0.id, project: project.name) }
    }

    private var markRead: (() -> Void)? {
        guard let terminal, let finished, !finished.seen else { return nil }
        return { model.markSessionRead(terminal: terminal.id, project: project.name) }
    }

    private var markUnread: (() -> Void)? {
        guard let terminal, let finished, model.canMarkAgentUnread(finished) else { return nil }
        return { model.markSessionUnread(terminal: terminal.id, project: project.name) }
    }

    func body(content: Content) -> some View {
        @Bindable var git = sharedGit ?? ownGit
        content
            .navigationDestination(isPresented: $git.changes) { GitReviewView(project: project, from: terminal?.id).environment(model) }
            .navigationDestination(isPresented: $git.issues) { RepoIssuesScreen(project: project).environment(model) }
            .navigationDestination(isPresented: $git.waiting) { PrInboxScreen(project: project).environment(model) }
            .navigationDestination(isPresented: $showFiles) { ProjectFilesScreen(project: project).environment(model) }
            .navigationDestination(isPresented: $showMemory) { MemoryScreen(project: project).environment(model) }
            .navigationDestination(isPresented: $showCommands) { CommandsScreen(project: project.name).environment(model) }
            .navigationDestination(isPresented: $showNotes) { NotesScreen(project: project.name).environment(model) }
            .navigationDestination(isPresented: $showAutomations) { AutomationsView(project: project.name).environment(model) }
            .navigationDestination(isPresented: $showHistory) { CommitHistoryScreen(project: project).environment(model) }
            .sheet(isPresented: $git.branch) {
                GitBranchSheet(project: project).environment(model)
            }
            .sheet(isPresented: $git.createPr) {
                GitPrSheet(project: project, onSpawnedTerminal: onSpawnedTerminal).environment(model)
            }
            .sheet(isPresented: $showAutoSheet) {
                GitAutoSheet(project: project, onSpawnedTerminal: onSpawnedTerminal).environment(model)
            }
            .sheet(item: $reviewersFor) { key in
                PrReviewersSheet(key: key).environment(model)
            }
            .sheet(isPresented: $git.review) {
                PrReviewSheet(project: project, onSpawnedTerminal: onSpawnedTerminal).environment(model)
            }
            .sheet(isPresented: $git.checks) {
                GitChecksSheet(project: project, onSpawnedTerminal: onSpawnedTerminal).environment(model)
            }
            .sheet(isPresented: $showResume) {
                ResumeSessionSheet(project: project, onOpen: { onSpawnedTerminal?($0) }).environment(model)
            }
            .confirmationDialog(
                discardPrompt.title,
                isPresented: $confirmingDiscard,
                titleVisibility: .visible
            ) {
                Button(discardPrompt.confirm, role: .destructive) {
                    Haptics.warning()
                    AppLock.shared.confirm("Discard every change in \(project.label)") { model.git.discardAll(project.name) }
                }
                Button("Cancel", role: .cancel) {}
            } message: {
                Text(discardPrompt.message)
            }
            // Gated on isVisible because several screens in one navigation stack
            // host this modifier — without it a single gitOpError would try to
            // present an alert on every one at once. The review screen owns its
            // own copy of this alert, hence the !git.changes gate too.
            .alert(
                model.git.opError[project.name]?.title ?? "",
                isPresented: Binding(
                    get: { isVisible && !git.changes && !git.checks && !git.createPr && !showAutoSheet
                        && model.git.opError[project.name] != nil },
                    set: { if !$0 { model.git.opError[project.name] = nil } }
                )
            ) {
                GitOpErrorButtons(git: model.git, project: project.name, onResolve: { git.changes = true })
            } message: {
                Text(model.git.opError[project.name]?.message ?? "")
            }
            .gitNotice(project: project.name, isActive: isVisible && !git.changes) { step in
                switch step {
                case .checks: git.checks = true
                case .createPr: git.createPr = true
                }
            }
            .actionRunGauntlet($gauntlet) { action, values in
                dispatch(action, inputValues: values, deferred: true)
            }
            .sheet(item: $activeBgRun) { run in
                BackgroundRunSheet(run: run).environment(model)
            }
            .sheet(isPresented: $showTerminalSettings) { TerminalSettingsSheet() }
            .sheet(isPresented: $showingConfig) {
                ProjectConfigView(project: project).environment(model)
            }
            .projectActionsSheet(project: project, isPresented: $showActions, onRun: beginRun,
                                 onRunWith: { dispatch($0, inputValues: $1, deferred: false) })
            .sheet(item: $appAction) { action in
                ActionAppScreen(project: project.name, action: action, onSpawnedTerminal: onSpawnedTerminal)
                    .environment(model)
            }
            .tabRenameAlert($renamingTab)
            .alert("Rename project", isPresented: $renaming) {
                TextField("Project name", text: $renameText)
                Button("Cancel", role: .cancel) {}
                Button("Save") { model.renameProject(project, name: renameText) }
            } message: {
                Text("Set a display name for this project. Leave it blank to use the project id.")
            }
            .workStatusNotePrompt(project: project, noteFor: $noteFor)
            .sheet(isPresented: $editingAbout) {
                ProjectAboutSheet(project: project, editing: true).environment(model)
            }
            .sheet(isPresented: $duplicating) {
                DuplicateOptionsView(project: project, defaults: model.duplicateDefaults) { options in
                    model.duplicateProject(project, options: options)
                }
                .environment(model)
            }
            .claudeConsentPrompt($claudeConsent)
            .yieldsKeyboard(while: covered) {
                terminal.map { model.composerStore(for: $0.id, project: $0.project, label: $0.label) }
            }
            .toolbar {
                if !project.actions.isEmpty {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button { showActions = true } label: {
                            Label("Actions", systemImage: "bolt")
                        }
                    }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    ProjectRunControl(project: project,
                                      pending: pending,
                                      changedCount: changedCount,
                                      onStart: { model.startProject(project, profile: $0) },
                                      onStop: { model.confirmStop(project) },
                                      onRestart: { model.restartProject(project) },
                                      onReviewChanges: { git.changes = true },
                                      onFiles: model.canBrowseFiles(project) ? { showFiles = true } : nil,
                                      onResumeSession: model.canResumeSessions(project) ? { showResume = true } : nil,
                                      onMemory: { showMemory = true },
                                      onCommands: model.lpmCommandsAvailable ? { showCommands = true } : nil,
                                      onNotes: { showNotes = true },
                                      onAutomations: { showAutomations = true },
                                      onSwitchBranch: { git.branch = true },
                                      onCreatePr: { git.createPr = true },
                                      onHistory: model.canShowHistory(project) ? { showHistory = true } : nil,
                                      onAuto: { kind in
                                          model.gitAuto.start(project.name, kind: kind)
                                          showAutoSheet = true
                                      },
                                      onDiscard: { confirmingDiscard = true },
                                      onChecks: { git.checks = true },
                                      onWaitingReview: model.prReview.canReview(project.name) ? { git.waiting = true } : nil,
                                      onReviewers: ownPr.map { key in { reviewersFor = key } },
                                      onUpdateBranch: ownPr.map { key in { updateBranch(key) } },
                                      terminal: terminal,
                                      onFind: onFind,
                                      lastOutput: lastOutput.flatMap { $0.command.isEmpty ? nil : $0 },
                                      onFinishPaused: finishPaused,
                                      onUndoTurns: onUndoTurns,
                                      onMarkRead: markRead,
                                      onMarkUnread: markUnread,
                                      viewMode: viewMode,
                                      modeMenu: modeMenu, modelMenu: modelMenu,
                                      renamesTab: terminal != nil,
                                      onRename: rename,
                                      onAbout: model.canEditAbout ? { editingAbout = true } : nil,
                                      onDuplicate: project.isRemote ? nil : { duplicating = true },
                                      onTerminalSettings: { showTerminalSettings = true },
                                      onConfigure: { showingConfig = true },
                                      noteFor: $noteFor,
                                      claudeConsent: $claudeConsent)
                        .environment(model)
                }
            }
            .onAppear {
                isVisible = true
                model.git.load(project.name)
                if !project.isRemote {
                    model.loadClaudeAccounts()
                    model.loadCodexAccounts()
                }
            }
            .onDisappear { isVisible = false }
            .modifier(GitChecksFollower(project: project.name))
    }

    /// The branch's open pull request on GitHub, when the Mac can change it.
    private var ownPr: PrKey? {
        guard model.prReview.available, let pr = model.gitChecks.checks(project.name)?.pr,
              pr.site == "GitHub" else { return nil }
        return PrKey(project: project.name, number: pr.number)
    }

    private func updateBranch(_ key: PrKey) {
        Haptics.tap()
        model.prReview.updateBranch(key, fromMenu: true)
    }

    private func rename() {
        if let terminal {
            renamingTab = TabRename(terminal)
        } else {
            renameText = project.label
            renaming = true
        }
    }

    // Action run flow — mirrors the desktop gauntlet (inputs → confirm → dispatch).
    // Non-terminal actions run headlessly on the Mac with logs streamed back;
    // terminal/command actions relay to the Mac's terminal flow (confirmed:true so
    // the Mac doesn't re-prompt).
    private func beginRun(_ action: Action) {
        if model.actionPopups.opensApp(action) {
            appAction = action
            return
        }
        if !gauntlet.begin(action) { dispatch(action, inputValues: [:], deferred: false) }
    }
    private func dispatch(_ action: Action, inputValues: [String: String], deferred: Bool) {
        if action.runsInBackground {
            let runId = model.startBackgroundAction(project: project.name, action: action.name,
                                                    label: action.label, inputValues: inputValues)
            let present = { activeBgRun = model.backgroundRunInfo[runId] }
            // A run reached from a dismissing sheet/alert waits for it to settle
            // before this sheet is presented (SwiftUI can't stack two at once).
            if deferred { DispatchQueue.main.asyncAfter(deadline: .now() + 0.4, execute: present) }
            else { present() }
        } else {
            model.runAction(project.name, action: action.name, inputValues: inputValues,
                            confirmed: true, onSpawn: onSpawnedTerminal)
        }
    }
}

extension View {
    func projectMenuToolbar(project: Project, terminal: TerminalInfo? = nil, git: ProjectGitScreens? = nil,
                            onFind: (() -> Void)? = nil, lastOutput: TerminalLastOutput? = nil,
                            onUndoTurns: (() -> Void)? = nil,
                            viewMode: Binding<TerminalViewMode>? = nil,
                            modeMenu: ConversationModeMenu? = nil,
                            modelMenu: ConversationModelMenu? = nil,
                            onSpawnedTerminal: ((TerminalInfo) -> Void)? = nil) -> some View {
        modifier(ProjectMenuHost(project: project, terminal: terminal, sharedGit: git, onFind: onFind, lastOutput: lastOutput,
                                 onUndoTurns: onUndoTurns, viewMode: viewMode, modeMenu: modeMenu, modelMenu: modelMenu,
                                 onSpawnedTerminal: onSpawnedTerminal))
    }
}

/// Whether the ⋯ menu's review screen, branch sheet and CI sheet are up, and the
/// Issues list. The project's screen holds it so its Git rows and title open the
/// very same ones.
@Observable
final class ProjectGitScreens {
    var changes = false
    var branch = false
    var checks = false
    var review = false
    /// Writing the branch's pull request.
    var createPr = false
    /// The pull requests waiting on your review.
    var waiting = false
    var issues = false
    /// Merging this copy into the project it was made from.
    var mergeInto = false
}

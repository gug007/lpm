import SwiftUI

/// The git review screen for a project: how many files changed and how many are
/// viewed, then every changed file with its whole diff under a header that pins
/// while it scrolls, and a pinned "Commit N files" that opens the commit sheet.
/// When the GitHub CLI is available it also offers "Create Pull Request".
struct GitReviewView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.scenePhase) private var scenePhase
    let project: Project
    /// A file to open the screen on, scrolled to and expanded.
    var focus: String? = nil
    /// The tab it was opened from, which comments on the changes go to first.
    var from: String? = nil
    @State private var focused = false

    // The draft as it stood when the Mac was asked for a message: a reply that
    // lands after the user typed is dropped, so their text wins.
    @State private var draftAtGenerate: String?
    @State private var autoDraftTried = false
    // Collapse the user chose per file; a file without a choice is collapsed once
    // it's viewed.
    @State private var collapsed: [String: Bool] = [:]
    @State private var pins = HeaderPins()
    @State private var showCommit = false
    @State private var showPrSheet = false
    @State private var showChecks = false
    @State private var asking: AskContext?
    @State private var commenting: ReviewCommentDraft?
    // The file whose Discard waits on the confirmation.
    @State private var discarding: DiscardFilePrompt?
    @State private var openTerminal: TerminalInfo?
    @State private var isVisible = false
    @State private var scope = ReviewScope.uncommitted

    private var name: String { project.name }

    // The commit being written lives in the store, so leaving the screen keeps it.
    private var draft: CommitDraft {
        get { model.git.commitDrafts[name] ?? CommitDraft() }
        nonmutating set { model.git.commitDrafts[name] = newValue }
    }
    private var snapshot: GitSnapshot? { model.git.snapshots[name] }
    private var loadError: String? { model.git.loadError[name] }
    private var loading: Bool { model.git.loading.contains(name) }
    private var changedFiles: [GitFile]? {
        guard let s = snapshot, s.isRepo, !s.files.isEmpty else { return nil }
        return s.files
    }

    private var selectedCount: Int {
        (snapshot?.files ?? []).filter { draft.includes($0.path) }.count
    }

    /// Where the branch stands while Uncommitted is on show with nothing in it.
    private var cleanAt: String? {
        guard scope == .uncommitted, model.connection == .ready, let s = snapshot,
              s.isRepo, s.files.isEmpty, s.merge == nil else { return nil }
        return "\(s.branch) \(s.ahead)"
    }

    private var scopes: [ReviewScope] {
        guard snapshot?.isRepo == true else { return [] }
        return [.uncommitted] + (model.gitExtras.canTurnScope ? [.turn] : [])
            + (model.gitExtras.canBranchScope ? [.branch] : [])
    }

    private func fileCount(_ scope: ReviewScope) -> Int? {
        switch scope {
        case .uncommitted: nil
        case .turn: model.gitExtras.turns[name]?.files.count
        case .branch: model.gitExtras.branchScopes[name]?.files.count
        }
    }

    var body: some View {
        Group {
            switch scope {
            case .uncommitted: uncommittedList
            case .turn:
                GitTurnReviewList(project: project, onAsk: { asking = $0 }, onComment: { commenting = $0 },
                                  commentsBar: commentsBar)
            case .branch:
                GitBranchReviewList(project: project, onCreatePr: { showPrSheet = true }, onAsk: { asking = $0 },
                                    onComment: { commenting = $0 }, commentsBar: commentsBar)
            }
        }
        .safeAreaInset(edge: .top, spacing: 0) {
            if scopes.count > 1 {
                ReviewScopePicker(scope: $scope, scopes: scopes, files: fileCount)
            }
        }
        .navigationTitle("Changes")
        .navigationBarTitleDisplayMode(.inline)
        .gitNotice(project: name, isActive: isVisible) { step in
            switch step {
            case .checks: showChecks = true
            case .createPr: showPrSheet = true
            }
        }
        .toolbar {
            ToolbarItem(placement: .principal) {
                switch scope {
                case .uncommitted: ChangesTitle(project: name)
                case .turn:
                    ChangesTitle(project: GitExtrasStore.turnKey(name), files: model.gitExtras.turns[name]?.files ?? [])
                case .branch:
                    ChangesTitle(project: GitExtrasStore.branchKey(name),
                                 files: model.gitExtras.branchScopes[name]?.files ?? [])
                }
            }
        }
        // The watch only reports changes from here on, so whatever changed
        // since the last snapshot is fetched now.
        .onAppear {
            isVisible = true
            model.git.watch(name)
            model.git.refreshWatched(name)
        }
        .onDisappear {
            isVisible = false
            model.git.unwatch(name)
        }
        // With nothing uncommitted, what the other scopes hold is offered instead.
        .onChange(of: cleanAt, initial: true) { _, at in
            guard at != nil else { return }
            model.gitExtras.loadTurn(name)
            model.gitExtras.loadBranch(name)
        }
        // A file changed again since it was viewed opens back up.
        .onChange(of: model.git.changedSinceViewed[name]) { _, changed in
            for path in (changed ?? [:]).keys { collapsed[path] = nil }
        }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active { model.git.refreshWatched(name) }
        }
        .onChange(of: model.git.generatingMessage.contains(name)) { _, generating in
            if generating { draftAtGenerate = draft.message }
        }
        .onChange(of: model.git.generatedMessage[name]) { _, m in
            guard let m else { return }
            model.git.consumeGeneratedMessage(name)
            autoDraftTried = false
            if draft.message == draftAtGenerate {
                draft.take(m)
            }
            draftAtGenerate = nil
        }
        .onChange(of: model.git.commitTick[name]) { _, _ in
            draftAtGenerate = nil
            autoDraftTried = false
        }
        // Gated on isVisible: a terminal pushed from this screen hosts the
        // project menu, whose git ops report into the same gitOpError slot —
        // without the gate both screens would try to present this alert. The
        // commit sheet and the pull request sheet report their own failures while
        // they're up, and one from the CI sheet waits until it's closed.
        .alert(
            model.git.opError[name]?.title ?? "",
            isPresented: Binding(get: { isVisible && !showCommit && !showPrSheet && !showChecks && model.git.opError[name] != nil },
                                 set: { if !$0 { model.git.opError[name] = nil } })
        ) {
            GitOpErrorButtons(git: model.git, project: name)
        } message: {
            Text(model.git.opError[name]?.message ?? "")
        }
        // A hook that stopped a commit after its sheet closed brings the sheet
        // back, with its panel.
        .onChange(of: model.git.hookFailures[name]) { _, failure in
            if failure != nil, !showCommit, !showPrSheet { showCommit = true }
        }
        .sheet(isPresented: $showCommit) {
            GitCommitSheet(project: name,
                           draft: Binding(get: { draft }, set: { draft = $0 }),
                           autoDraftTried: $autoDraftTried,
                           onSpawnedTerminal: { term in
                               DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { openTerminal = term }
                           })
                .environment(model)
        }
        .sheet(isPresented: $showPrSheet) {
            GitPrSheet(project: project, onSpawnedTerminal: { openTerminal = $0 })
                .environment(model)
        }
        .sheet(isPresented: $showChecks) {
            GitChecksSheet(project: project, onSpawnedTerminal: { openTerminal = $0 })
                .environment(model)
        }
        .confirmationDialog(
            discarding?.title ?? "",
            isPresented: Binding(get: { discarding != nil }, set: { if !$0 { discarding = nil } }),
            titleVisibility: .visible,
            presenting: discarding
        ) { prompt in
            Button(prompt.confirm, role: .destructive) {
                Haptics.warning()
                AppLock.shared.confirm(prompt.reason) { model.git.discardFile(name, prompt) }
            }
            Button("Cancel", role: .cancel) {}
        } message: { Text($0.message) }
        .sheet(item: $asking) { ctx in
            AgentAskSheet(project: project, path: ctx.path, diffText: ctx.diffText) { term, prompt in
                sendToAgent(term, prompt)
            }
            .environment(model)
        }
        .sheet(item: $commenting) { ReviewCommentSheet(draft: $0).environment(model) }
        .navigationDestination(item: $openTerminal) { TerminalScreen(term: $0, project: project).environment(model) }
    }

    private var uncommittedList: some View {
        ScrollViewReader { proxy in
            List {
                if let merge = snapshot?.merge, model.git.canResolveConflicts {
                    Section {
                        MergeConflictsSection(project: name, merge: merge, branch: snapshot?.branch ?? "")
                            .listRowInsets(EdgeInsets())
                            .listRowSeparator(.hidden)
                    }
                }
                if let files = changedFiles {
                    Section {
                        ReviewSummary(total: files.count, viewed: viewedCount(files))
                            .listRowInsets(EdgeInsets())
                            .listRowSeparator(.hidden)
                    }
                    ForEach(files) { file in
                        GitFileSection(
                            project: name,
                            file: file,
                            picture: ChangedPicture(project: name, path: file.path, status: file.status,
                                                    oldPath: file.oldPath, review: .working, stamp: file.stamp),
                            selected: draft.includes(file.path),
                            pick: draft.picks[file.path],
                            collapsed: isCollapsed(file.path),
                            toggleSelected: { draft.toggle(file.path) },
                            toggleCollapsed: { toggleCollapsed(file.path) },
                            toggleViewed: {
                                toggleViewedInPlace(model.git, key: name, path: file.path,
                                                    wasOpen: !isCollapsed(file.path), collapsed: $collapsed,
                                                    pins: pins, proxy: proxy)
                            },
                            onAsk: { diffText in asking = AskContext(path: file.path, diffText: diffText) },
                            onComment: { commenting = $0 },
                            onDiscard: model.git.canDiscardFiles ? { discarding = DiscardFilePrompt(file) } : nil,
                            pins: pins
                        )
                    }
                    if snapshot?.ghCli == true {
                        prSection
                    }
                }
            }
            .listStyle(.plain)
            .listSectionSpacing(0)
            .environment(\.defaultMinListRowHeight, HunkSeparator.height)
            .scrollDismissesKeyboard(.interactively)
            .refreshable { await refresh() }
            .overlay { stateOverlay }
            .safeAreaInset(edge: .bottom, spacing: 0) {
                VStack(spacing: 0) {
                    commentsBar
                    if let files = changedFiles {
                        if let draft = model.git.commitDrafts[name], !draft.isEmpty {
                            CommitDraftChip(draft: draft, files: files) { model.git.clearCommitDraft(name) }
                        }
                        CommitBar(selected: selectedCount, committing: model.git.committing.contains(name)) {
                            showCommit = true
                        }
                    }
                }
            }
            .ownsBottomEdge()
            .animation(.default, value: snapshot?.files.count ?? -1)
            .toolbar {
                if let files = changedFiles {
                    ToolbarItem(placement: .topBarTrailing) {
                        ReviewJumpMenu(key: name, files: files, proxy: proxy)
                    }
                }
            }
            .task(id: changedFiles?.contains { $0.path == focus } == true) {
                guard let focus, !focused, changedFiles?.contains(where: { $0.path == focus }) == true else { return }
                focused = true
                collapsed[focus] = false
                try? await Task.sleep(for: .milliseconds(300))
                withAnimation { proxy.scrollTo("file-" + focus, anchor: .top) }
            }
        }
    }

    private var commentsBar: ReviewCommentsBar {
        ReviewCommentsBar(project: name, from: from) { term in
            guard let prompt = model.reviewComments.take(name, for: term.id) else { return }
            Haptics.tap()
            sendToAgent(term, prompt)
        }
    }

    private func sendToAgent(_ term: TerminalInfo, _ prompt: String) {
        model.recordHistory(project: name, id: term.id, label: term.label, text: prompt)
        model.pendingAgentPrompt[term.id] = prompt
        asking = nil
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) {
            openTerminal = term
        }
    }

    private func viewedCount(_ files: [GitFile]) -> Int {
        files.filter { model.git.isViewed(name, path: $0.path) }.count
    }

    private func isCollapsed(_ path: String) -> Bool {
        collapsed[path] ?? model.git.isViewed(name, path: path)
    }

    private var prSection: some View {
        Section {
            Button {
                showPrSheet = true
            } label: {
                Label("Create Pull Request", systemImage: "arrow.triangle.pull")
            }
            .padding(.vertical, 6)
        }
    }

    // MARK: state overlay

    @ViewBuilder
    private var stateOverlay: some View {
        if let s = snapshot, !s.isRepo {
            ContentUnavailableView {
                Label("Not a git repository", systemImage: "folder.badge.questionmark")
            } description: {
                Text("This project isn't tracked by git, so there's nothing to review.")
            }
        } else if let s = snapshot, s.files.isEmpty, s.merge == nil {
            NothingUncommitted(files: fileCount, onShow: { scope = $0 },
                               onCreatePr: s.ghCli ? { showPrSheet = true } : nil)
        } else if snapshot == nil {
            if let loadError, !loading {
                ContentUnavailableView {
                    Label("Can't reach your Mac", systemImage: "wifi.slash")
                } description: {
                    Text(loadError)
                } actions: {
                    Button("Retry") { model.git.load(name) }
                        .buttonStyle(.borderedProminent)
                }
            } else {
                GitReviewSkeleton()
            }
        }
    }

    // MARK: actions

    private func toggleCollapsed(_ path: String) {
        let now = !isCollapsed(path)
        withAnimation(.easeInOut(duration: 0.15)) { collapsed[path] = now }
    }

    private func refresh() async {
        model.git.load(name)
        try? await Task.sleep(nanoseconds: 600_000_000)
    }
}

/// One "Ask agent…" invocation: the file path and the diff text to attach.
struct AskContext: Identifiable {
    let id = UUID()
    let path: String
    let diffText: String
}

/// Where each file's header and first diff row sit on screen, so marking a file
/// viewed can tell a header pinned over its scrolled diff from one in place. A
/// plain class: scrolling updates it without re-rendering the review.
final class HeaderPins {
    private var headerBottom: [String: CGFloat] = [:]
    private var firstRowTop: [String: CGFloat] = [:]

    func header(_ path: String, bottom: CGFloat) { headerBottom[path] = bottom }
    func firstRow(_ path: String, top: CGFloat) { firstRowTop[path] = top }

    func isPinned(_ path: String) -> Bool {
        guard let bottom = headerBottom[path], let top = firstRowTop[path] else { return false }
        return top < bottom - 1
    }
}

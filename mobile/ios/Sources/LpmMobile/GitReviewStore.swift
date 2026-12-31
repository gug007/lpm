import Foundation
import SwiftUI

/// A per-file box holding that file's parsed diff, so one file's parse landing only
/// re-evaluates the view reading this box — not every visible file section, which a
/// single shared counter would have done during the lazy-load burst.
@Observable @MainActor
final class ParsedEntry {
    var parsed: ParsedDiff?
    /// The same without its whitespace changes; nil when it has none.
    var quiet: ParsedDiff?
}

/// The git-review state for every project, plus the operations that drive it.
/// Owned by `AppModel` and reached as `model.git`; split out so the ~40 review
/// properties observe and reset independently of the rest of the app. The client
/// transport still lives on `AppModel`; this store reaches it through `model`.
@Observable @MainActor
final class GitReviewStore {
    @ObservationIgnored weak var model: AppModel?
    private var client: LpmClient? { model?.client }

    // The last-loaded repository snapshot, and the load's error/in-flight state.
    var snapshots: [String: GitSnapshot] = [:]
    var loadError: [String: String] = [:]
    var loading: Set<String> = []
    /// Projects whose last load got no snapshot: the one held, if any, is from before it.
    private(set) var loadFailed: Set<String> = []
    // Long ops in flight, so each affordance can show its own spinner and
    // conflicting ops can be serialized.
    var pushing: Set<String> = []
    var committing: Set<String> = []
    // Commits that push once they land (the commit sheet's Commit and Push), kept
    // until that push finishes: the commit's draft clears and its sheet closes then.
    var commitPushing: Set<String> = []
    // Pushes going out again after one that failed under its commit, with what to say
    // once they're through (see GitReviewStore+Push).
    @ObservationIgnored var repushes: [String: String] = [:]
    var generatingMessage: Set<String> = []
    var generatingPr: Set<String> = []
    var creatingPr: Set<String> = []
    // Push/commit/generate-message failures surface on the review screen; PR
    // draft/create failures surface inside the PR sheet, kept separate so an open
    // sheet's error doesn't also fire the screen's alert.
    var opError: [String: GitOpError] = [:] {
        didSet {
            for (k, v) in opError where oldValue[k] != v { Haptics.error(); break }
        }
    }
    var prError: [String: String] = [:]
    /// The Claude limit a project's last commit message or PR draft stopped at,
    /// for its sheet to offer another account; and who wrote the last one after
    /// a stop.
    var genLimit: [String: AILimitReply] = [:]
    var genRetried: [String: AIRetried] = [:]
    var prLimit: [String: AILimitReply] = [:]
    var prRetried: [String: AIRetried] = [:]
    @ObservationIgnored private var pendingRetry: [String: AIRetry] = [:]
    @ObservationIgnored private var pendingPrRetry: [String: AIRetry] = [:]
    // One-shot signals the view consumes then clears: a generated commit message,
    // a bumped counter on a successful commit, a drafted PR, a created PR's URL.
    var generatedMessage: [String: String] = [:]
    var commitTick: [String: Int] = [:]
    /// Counts the times a project's files were said to have changed, or may have.
    var changeTick: [String: Int] = [:]
    /// The hook that stopped a project's last commit, for the commit sheet's
    /// panel, and that commit as it was asked for.
    var hookFailures: [String: CommitHookFailure] = [:]
    var stoppedCommits: [String: PendingCommit] = [:]
    var prDraft: [String: GitPrDraft] = [:]
    var createdPrURL: [String: String] = [:]
    // A finished pull/push/fetch/commit's confirmation, cleared after a moment.
    var notice: [String: GitNotice] = [:]
    @ObservationIgnored private var noticeExpiry: [String: DispatchWorkItem] = [:]
    // Per-file diffs, keyed by diffKey(project, path).
    var diffs: [String: GitDiffResult] = [:]
    var diffLoading: Set<String> = []
    var diffError: [String: String] = [:]
    // Files the user marked "viewed" on the review screen, keyed by project. Session
    // scoped: kept across snapshot refreshes, cleared on logout.
    var viewed: [String: Set<String>] = [:]
    // Files whose diff changed after they were marked viewed, and when — they lose
    // Viewed so a second pass isn't committed unseen. Project -> path -> time.
    var changedSinceViewed: [String: [String: Date]] = [:]
    // The diff each viewed file had when it was marked, by diffKey.
    @ObservationIgnored var viewedDiff: [String: Int] = [:]
    // The commit being written per project, kept while the screen comes and goes.
    var commitDrafts: [String: CommitDraft] = [:]
    // Git menu ops (Pull/Fetch/Discard/Undo Auto Pull) in flight; their failures
    // also surface via opError, presented on the project screen when the review
    // screen is closed.
    var pulling: Set<String> = []
    var fetching: Set<String> = []
    var discarding: Set<String> = []
    // The one file a running discard is of, for its notice.
    @ObservationIgnored var discardingFile: [String: DiscardFilePrompt] = [:]
    var restoringDiscard: Set<String> = []
    // The merge-conflicts panel: what was asked of the Mac, what the AI working
    // through a project's conflicts is doing, and the sides picked from here.
    var conflictOps: [String: GitConflictOp] = [:]
    var resolvingConflicts: [String: String] = [:]
    var conflictSides: [String: [String: GitConflictSide]] = [:]
    // Rebases told to go on, with their branch, until a snapshot says how far they got.
    @ObservationIgnored var rebasesContinued: [String: String] = [:]
    var undoingAutoPull: Set<String> = []
    // Switch-branch sheet state: the loaded branch list + current branch, load/
    // checkout errors (kept separate so they show inside the sheet), the branch
    // being checked out, and a tick the sheet observes to dismiss on success.
    var branches: [String: [GitBranch]] = [:]
    var currentBranch: [String: String] = [:]
    var branchesLoading: Set<String> = []
    var branchError: [String: String] = [:]
    // Each project's pull requests by the branch they were made from.
    var branchPulls: [String: [String: GitBranchPull]] = [:]
    var checkingOut: [String: String] = [:]
    var checkoutTick: [String: Int] = [:]
    // Projects with a new-branch creation in flight (from the switch-branch sheet).
    var creatingBranch: Set<String> = []

    // Parsed diffs (line classification + measured width), keyed by diffKey, each in
    // its own observable box so scrolling the review list doesn't re-parse a file's
    // diff on every body evaluation and one file's parse landing invalidates only
    // that file's section. A box's `parsed` is nil until its build lands.
    /// The unchanged lines put back around those diffs' changes.
    let gaps = DiffGapsStore()
    @ObservationIgnored private var parsedEntries: [String: ParsedEntry] = [:]
    // Projects whose review screen is open (watching), so a snapshot only triggers a
    // prefetch of every file's diff while the review screen is actually showing.
    @ObservationIgnored private(set) var watching: Set<String> = []
    // Terminal headers open per project, each following its snapshot (see follow).
    @ObservationIgnored private var followers: [String: Int] = [:]
    // Debounce per project for the git-changed push, so a burst of file writes
    // collapses into one refresh.
    @ObservationIgnored private var changedWork: [String: DispatchWorkItem] = [:]
    // The file stamp each loaded diff was fetched at, keyed by diffKey, so a
    // live refresh only re-fetches diffs whose file actually changed.
    @ObservationIgnored private var diffStamp: [String: String] = [:]
    // Per-project paths whose diffs are queued for the next coalesced `gitDiffs`
    // batch, plus the pending flush work item, so a burst of lazy per-file loads
    // (initial appear + reconcile) collapses into one round trip.
    @ObservationIgnored private var diffPending: [String: Set<String>] = [:]
    @ObservationIgnored private var diffFlush: [String: DispatchWorkItem] = [:]
    // Projects whose next snapshot arrival should reconcile loaded diffs against
    // the new stamps (set by a git-changed refresh, consumed in applySnapshot).
    @ObservationIgnored private var pendingWatchRefresh: Set<String> = []

    // A one-shot timeout per git op (keyed "op\u{0}project"), invalidated when its
    // reply lands so a late timeout can't clear a newer in-flight op.
    @ObservationIgnored private let timeout = GenerationTimeout<String>()

    func diffKey(_ project: String, _ path: String) -> String { project + "\n" + path }

    /// The observable box for a file's parsed diff, created on first access. A view
    /// reads its `parsed` so only that box's mutation re-evaluates that view.
    func parsedEntry(_ project: String, path: String) -> ParsedEntry {
        entry(for: diffKey(project, path))
    }

    private func entry(for key: String) -> ParsedEntry {
        if let e = parsedEntries[key] { return e }
        let e = ParsedEntry()
        parsedEntries[key] = e
        return e
    }

    /// The parsed + highlighted diff for a file. Read-only: the value is built off
    /// the main thread when the diff arrives (see applyDiff); nil until that lands,
    /// so views keep showing their loading state. Reading it observes the file's box.
    func parsedDiff(_ project: String, path: String) -> ParsedDiff? {
        parsedEntry(project, path: path).parsed
    }

    /// What the review draws of a file's diff: without its whitespace changes when those
    /// are hidden.
    func shownDiff(_ project: String, path: String, hidesWhitespace: Bool) -> ParsedDiff? {
        let entry = parsedEntry(project, path: path)
        guard hidesWhitespace, entry.parsed != nil else { return entry.parsed }
        return entry.quiet ?? entry.parsed
    }

    /// Build ParsedDiff (parse + syntax highlight) off the main thread, then publish
    /// it into the file's box — but only if the file's diff hasn't changed underneath
    /// us. Setting the box's `parsed` re-evaluates only that file's section.
    func buildParsedDiff(key: String, diff: String, ext: String) {
        let box = entry(for: key)
        let opened = gaps.opened(key)
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            let text = opened.flatMap { DiffExpansion.text(diff, file: $0.file, opened: $0.ranges) }
            let parsed = ParsedDiff(text ?? diff, ext: ext)
            let quiet = DiffWhitespace.hidden(text ?? diff, opened: text == nil ? [] : opened?.ranges ?? [])
                .map { ParsedDiff($0, ext: ext) }
            DispatchQueue.main.async {
                guard let self, self.diffs[key]?.diff == diff else { return }
                box.parsed = parsed
                box.quiet = quiet
                if opened != nil { self.gaps.shown(key, fits: text != nil) }
            }
        }
    }

    /// Load the repository snapshot for the review screen. Coalesces concurrent
    /// loads; a timeout clears the spinner (and surfaces an error if nothing had
    /// loaded) so a dropped link can't spin forever.
    func load(_ project: String) {
        guard !loading.contains(project) else { return }
        loading.insert(project)
        loadFailed.remove(project)
        loadError[project] = nil
        client?.requestGit(project: project)
        armTimeout("git", project, seconds: 25) { [weak self] in self?.giveUpLoading(project) }
    }

    func giveUpLoading(_ project: String) {
        guard loading.remove(project) != nil else { return }
        loadFailed.insert(project)
        if snapshots[project] == nil {
            loadError[project] = "Couldn't reach your Mac. Pull to refresh."
        }
    }

    /// Apply one file's diff reply (from a single `gitDiff` or a `gitDiffs` batch
    /// entry): clear its timeout + loading state, and — unless the diff is
    /// byte-identical to the already-parsed one — cache it and rebuild its parse
    /// off the main thread. The remembered stamp is always refreshed.
    func applyDiff(_ project: String, path: String, result: GitDiffResult?, error: String?) {
        let key = diffKey(project, path)
        clearTimeout("diff\n" + path, project)
        diffLoading.remove(key)
        if let result {
            // Identical diff already parsed: keep the existing parse, just
            // refresh the remembered stamp and drop the loading state.
            if !result.binary, diffs[key]?.diff == result.diff, entry(for: key).parsed != nil {
                diffError[key] = nil
                recordDiffStamp(project, path: path, key: key)
                return
            }
            entry(for: key).parsed = nil
            if let old = diffs[key], !result.binary {
                model?.reviewComments.follow(project, path: path, from: old.diff, to: result.diff)
            }
            diffs[key] = result
            diffError[key] = nil
            recordDiffStamp(project, path: path, key: key)
            noteViewedDiff(project, path: path, key: key, diff: result.diff)
            model?.gitExtras.followPick(project, path: path)
            if !result.binary && !result.diff.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                refreshGaps(project, path: path, diff: result.diff)
            }
        } else {
            diffError[key] = error ?? "Your Mac didn't say why."
        }
    }

    /// Lazily fetch one file's diff. The per-key loading/error/timeout state is
    /// still owned here (each file section shows its own state), but the network
    /// request is coalesced: the path joins a per-project pending set flushed as a
    /// single `gitDiffs` batch after a short delay, so the initial visible burst
    /// and each reconcile burst collapse into one round trip. A retry re-enters
    /// here and rides the same path as a one-element batch.
    func loadDiff(_ project: String, path: String) {
        let key = diffKey(project, path)
        guard !diffLoading.contains(key) else { return }
        diffLoading.insert(key)
        diffError[key] = nil
        enqueueDiff(project, path: path)
        armTimeout("diff\n" + path, project, seconds: 30) { [weak self] in
            guard let self, self.diffLoading.remove(key) != nil else { return }
            if self.diffs[key] == nil {
                self.diffError[key] = "Your Mac didn't answer."
            }
        }
    }

    /// Add a path to the project's pending diff batch and (re)arm a ~50ms flush.
    private func enqueueDiff(_ project: String, path: String) {
        diffPending[project, default: []].insert(path)
        diffFlush[project]?.cancel()
        let work = DispatchWorkItem { [weak self] in self?.flushDiffs(project) }
        diffFlush[project] = work
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.05, execute: work)
    }

    /// Send one `gitDiffs` request for everything queued for a project.
    private func flushDiffs(_ project: String) {
        diffFlush[project] = nil
        guard let paths = diffPending.removeValue(forKey: project), !paths.isEmpty else { return }
        if let branchOf = GitExtrasStore.branchProject(project) {
            client?.requestBranchDiffs(project: branchOf, paths: Array(paths))
        } else if let turnOf = GitExtrasStore.turnProject(project) {
            model?.gitExtras.requestTurnDiffs(turnOf, paths: Array(paths))
        } else {
            client?.requestGitDiffs(project: project, paths: Array(paths))
        }
    }

    /// `pending` as it was asked for, pushing once it lands if it was going to. A
    /// failed push keeps the commit.
    func commit(_ project: String, _ pending: PendingCommit, skipHooks: Bool = false) {
        guard !committing.contains(project) else { return }
        if pending.push {
            guard !pushing.contains(project) else { return }
            commitPushing.insert(project)
        }
        committing.insert(project)
        opError[project] = nil
        hookFailures[project] = nil
        stoppedCommits[project] = pending
        client?.gitCommit(project: project, pending, skipHooks: skipHooks)
        armTimeout("commit", project, seconds: 120) { [weak self] in
            guard let self, self.committing.contains(project) else { return }
            self.finishCommit(project, error: "Commit timed out. Check your Mac and try again.")
        }
    }

    /// The hook panel's Commit Without Hooks: the stopped commit again with `--no-verify`.
    func commitWithoutHooks(_ project: String) {
        if let stopped = stoppedCommits[project] { commit(project, stopped, skipHooks: true) }
    }

    func dismissHookFailure(_ project: String) { hookFailures[project] = nil }

    func push(_ project: String) {
        guard !pushing.contains(project) else { return }
        pushing.insert(project)
        opError[project] = nil
        client?.gitPush(project: project)
        armTimeout("push", project, seconds: 120) { [weak self] in
            guard let self, self.pushing.contains(project) else { return }
            self.finishPush(project, error: "Push timed out. Check your Mac and try again.")
        }
    }

    /// `retry` sends it again after a limit, on another account, agent or model.
    func genMessage(_ project: String, files: [String], picks: [CommitPick] = [], retry: AIRetry? = nil) {
        guard !generatingMessage.contains(project) else { return }
        generatingMessage.insert(project)
        opError[project] = nil
        genLimit[project] = nil
        genRetried[project] = nil
        pendingRetry[project] = retry
        client?.gitGenMessage(project: project, files: files, picks: picks, retry: retry)
        armTimeout("genMessage", project, seconds: 120) { [weak self] in
            guard let self, self.generatingMessage.remove(project) != nil else { return }
            self.opError[project] = GitOpError(title: "Couldn't write a message", message: "Message generation timed out. Try again.")
        }
    }

    func genPr(_ project: String, retry: AIRetry? = nil) {
        guard !generatingPr.contains(project) else { return }
        generatingPr.insert(project)
        prError[project] = nil
        prLimit[project] = nil
        prRetried[project] = nil
        pendingPrRetry[project] = retry
        client?.gitGenPr(project: project, retry: retry)
        armTimeout("genPr", project, seconds: 120) { [weak self] in
            guard let self, self.generatingPr.remove(project) != nil else { return }
            self.prError[project] = "Draft generation timed out. Try again."
        }
    }

    func createPr(_ project: String, title: String, body: String, draft: Bool, closeIssue: Bool?) {
        guard !creatingPr.contains(project) else { return }
        creatingPr.insert(project)
        prError[project] = nil
        client?.gitCreatePr(project: project, title: title, body: body, draft: draft, closeIssue: closeIssue)
        armTimeout("createPr", project, seconds: 120) { [weak self] in
            guard let self, self.creatingPr.remove(project) != nil else { return }
            self.prError[project] = "Pull request creation timed out. Try again."
        }
    }

    /// Ask the Mac to watch this project's working tree while the review screen is
    /// open, so file changes push `git-changed`. The client re-sends on reconnect.
    func watch(_ project: String) {
        watching.insert(project)
        client?.watchGit(project: project)
    }
    func unwatch(_ project: String) {
        watching.remove(project)
        guard followers[project] == nil else { return }
        changedWork[project]?.cancel()
        changedWork[project] = nil
        client?.unwatchGit(project: project)
    }

    /// A terminal header showing the project's changes: the snapshot follows the
    /// working tree while one is open, without the review screen's diff prefetch.
    func follow(_ project: String) {
        followers[project, default: 0] += 1
        if followers[project] == 1 && !watching.contains(project) {
            client?.watchGit(project: project)
        }
        load(project)
    }

    func unfollow(_ project: String) {
        guard let count = followers[project] else { return }
        followers[project] = count > 1 ? count - 1 : nil
        guard count == 1, !watching.contains(project) else { return }
        changedWork[project]?.cancel()
        changedWork[project] = nil
        client?.unwatchGit(project: project)
    }

    /// A `git-changed` push (or a foreground return): reload the snapshot and
    /// re-fetch the diffs already loaded for this project, leaving selection,
    /// viewed, and collapse state untouched. Coalesced so a burst collapses to one.
    func changed(_ project: String) {
        changedWork[project]?.cancel()
        let work = DispatchWorkItem { [weak self] in self?.refreshWatched(project) }
        changedWork[project] = work
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5, execute: work)
    }

    /// Reload the snapshot; the diff reconciliation (which needs the new stamps)
    /// runs in applySnapshot once that snapshot lands.
    func refreshWatched(_ project: String) {
        changeTick[project, default: 0] += 1
        pendingWatchRefresh.insert(project)
        load(project)
    }

    /// While the review screen is open, fetch every changed file's diff as soon as
    /// the snapshot lands (one coalesced `gitDiffs` batch), so rows arrive at their
    /// full height instead of growing from a placeholder under the finger mid-scroll.
    /// Already-loaded or in-flight files are skipped; each row's onAppear stays as a
    /// fallback for any file whose diff didn't come back.
    private func prefetchDiffs(_ project: String) {
        if watching.contains(project) { loadMissingDiffs(project) }
    }

    /// Fetches the changed files' diffs that aren't here or on their way.
    func loadMissingDiffs(_ project: String) {
        for file in snapshots[project]?.files ?? [] {
            let key = diffKey(project, file.path)
            if diffs[key] == nil && !diffLoading.contains(key) {
                loadDiff(project, path: file.path)
            }
        }
    }

    /// After a watched snapshot arrives: re-fetch loaded diffs whose file stamp
    /// changed (or is unknown on either side).
    private func reconcileWatchedDiffs(_ project: String) {
        guard let files = snapshots[project]?.files else { return }
        let stampByPath = Dictionary(files.map { ($0.path, $0.stamp) }, uniquingKeysWith: { a, _ in a })
        reconcileDiffs(project, keep: Set(stampByPath.keys)) { key, path in
            let newStamp = stampByPath[path] ?? ""
            let remembered = diffStamp[key] ?? ""
            return newStamp.isEmpty || remembered.isEmpty || newStamp != remembered
        }
    }

    /// Re-fetches the loaded diffs `isStale` picks and drops those for files not
    /// in `keep`. Untouched files keep their cached parse.
    func reconcileDiffs(_ project: String, keep: Set<String>, isStale: (_ key: String, _ path: String) -> Bool) {
        let prefix = project + "\n"
        for key in Array(diffs.keys) where key.hasPrefix(prefix) {
            let path = String(key.dropFirst(prefix.count))
            if keep.contains(path) {
                if isStale(key, path) { loadDiff(project, path: path) }
            } else {
                diffs[key] = nil
                parsedEntries[key]?.parsed = nil
                diffStamp[key] = nil
                diffError[key] = nil
                diffLoading.remove(key)
            }
        }
    }

    private func recordDiffStamp(_ project: String, path: String, key: String) {
        diffStamp[key] = snapshots[project]?.files.first { $0.path == path }?.stamp ?? ""
    }

    func isViewed(_ project: String, path: String) -> Bool {
        viewed[project]?.contains(path) ?? false
    }

    func consumeGeneratedMessage(_ project: String) { generatedMessage[project] = nil }
    func consumePrDraft(_ project: String) { prDraft[project] = nil }
    func consumeCreatedPrURL(_ project: String) { createdPrURL[project] = nil }

    func pull(_ project: String) {
        guard !pulling.contains(project) else { return }
        pulling.insert(project)
        opError[project] = nil
        client?.gitPull(project: project)
        armTimeout("pull", project, seconds: 120) { [weak self] in
            guard let self, self.pulling.remove(project) != nil else { return }
            _ = self.pushAfterPull(project, pulled: false)
            self.opError[project] = GitOpError(title: "Pull failed", message: "Pull timed out. Check your Mac and try again.")
        }
    }

    func fetch(_ project: String) {
        guard !fetching.contains(project) else { return }
        fetching.insert(project)
        opError[project] = nil
        client?.gitFetch(project: project)
        armTimeout("fetch", project, seconds: 120) { [weak self] in
            guard let self, self.fetching.remove(project) != nil else { return }
            self.opError[project] = GitOpError(title: "Fetch failed", message: "Fetch timed out. Check your Mac and try again.")
        }
    }

    func undoAutoPull(_ project: String) {
        guard !undoingAutoPull.contains(project) else { return }
        undoingAutoPull.insert(project)
        opError[project] = nil
        client?.gitAutoPullUndo(project: project)
        armTimeout("autoPullUndo", project, seconds: 60) { [weak self] in
            guard let self, self.undoingAutoPull.remove(project) != nil else { return }
            self.opError[project] = GitOpError(title: "Couldn't undo the auto pull", message: "Undoing the auto pull timed out. Check your Mac and try again.")
        }
    }

    func loadBranches(_ project: String) {
        guard !branchesLoading.contains(project) else { return }
        branchesLoading.insert(project)
        branchError[project] = nil
        client?.requestGitBranches(project: project)
        armTimeout("branches", project, seconds: 30) { [weak self] in
            guard let self, self.branchesLoading.remove(project) != nil else { return }
            if self.branches[project] == nil {
                self.branchError[project] = "Couldn't load branches. Try again."
            }
        }
    }

    func checkout(_ project: String, branch: String, remote: String) {
        guard checkingOut[project] == nil else { return }
        checkingOut[project] = branch
        branchError[project] = nil
        client?.gitCheckout(project: project, branch: branch, remote: remote)
        armTimeout("checkout", project, seconds: 60) { [weak self] in
            guard let self, self.checkingOut[project] != nil else { return }
            self.checkingOut[project] = nil
            self.branchError[project] = "Switching branch timed out. Try again."
        }
    }

    /// Create a new branch off HEAD and check it out. The switch-branch sheet
    /// dismisses on success (via checkoutTick) once the snapshot refreshes.
    func createBranch(_ project: String, name: String, issue: Int? = nil) {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty, !creatingBranch.contains(project) else { return }
        creatingBranch.insert(project)
        branchError[project] = nil
        client?.gitCreateBranch(project: project, name: trimmed, issue: issue)
        armTimeout("createBranch", project, seconds: 30) { [weak self] in
            guard let self, self.creatingBranch.remove(project) != nil else { return }
            self.branchError[project] = "Creating the branch timed out. Try again."
        }
    }

    // MARK: reply handlers (driven by AppModel.wireGit)

    func applySnapshot(_ project: String, _ snapshot: GitSnapshot?, error: String?) {
        clearTimeout("git", project)
        loading.remove(project)
        if let snapshot {
            snapshots[project] = snapshot
            loadFailed.remove(project)
            loadError[project] = nil
            applyMerge(project, snapshot.merge)
            if pendingWatchRefresh.remove(project) != nil {
                reconcileWatchedDiffs(project)
            }
            prefetchDiffs(project)
        } else {
            loadFailed.insert(project)
            loadError[project] = error ?? "Couldn't read the repository."
        }
    }

    func finishCommit(_ project: String, error: String?, hook: CommitHookFailure? = nil) {
        clearTimeout("commit", project)
        committing.remove(project)
        if error != nil { model?.gitExtras.followStopped(project, hook: hook) }
        // A hook that stopped it gets the commit sheet's panel, not an alert.
        if let hook {
            commitPushing.remove(project)
            hookFailures[project] = hook.about(stoppedCommits[project]?.paths ?? [])
            Haptics.error()
        } else if let error {
            commitPushing.remove(project)
            opError[project] = GitOpError(title: "Commit failed", message: error)
        } else if commitPushing.contains(project) {
            load(project)
            push(project)
        } else {
            announce(project, "Committed successfully")
            model?.noteWin()
            landCommit(project)
            load(project)
        }
    }

    func finishPush(_ project: String, error: String?) {
        clearTimeout("push", project)
        pushing.remove(project)
        let afterCommit = commitPushing.remove(project) != nil
        let done = endPushAgain(project) ?? (afterCommit ? "Committed and pushed" : nil)
        if let error {
            opError[project] = done == nil ? GitOpError(title: "Push failed", message: error) : .unpushed(error)
        } else {
            announce(project, done ?? "Pushed", next: model?.gitChecks.stepAfterPush(project))
            model?.noteWin()
            load(project)
        }
        if afterCommit { landCommit(project) }
    }

    /// The commit is in: its draft goes with it, whether or not Changes is open.
    private func landCommit(_ project: String) {
        commitTick[project, default: 0] += 1
        clearCommitDraft(project)
    }

    func finishGenMessage(_ project: String, message: String?, error: String?,
                          limit: AILimitReply? = nil, retried: AIRetried? = nil) {
        clearTimeout("genMessage", project)
        generatingMessage.remove(project)
        let retry = pendingRetry.removeValue(forKey: project)
        if let message {
            genRetried[project] = retried ?? retry.map(AIRetried.init)
            generatedMessage[project] = message
        } else if let limit {
            Haptics.error()
            genLimit[project] = limit
        } else if let error {
            opError[project] = GitOpError(title: "Couldn't write a message", message: error)
        }
    }

    func finishGenPr(_ project: String, title: String?, body: String?, error: String?,
                     limit: AILimitReply? = nil, retried: AIRetried? = nil) {
        clearTimeout("genPr", project)
        generatingPr.remove(project)
        let retry = pendingPrRetry.removeValue(forKey: project)
        if let title, let body {
            prRetried[project] = retried ?? retry.map(AIRetried.init)
            prDraft[project] = GitPrDraft(title: title, body: body)
        } else if let limit {
            Haptics.error()
            prLimit[project] = limit
        } else if let error {
            prError[project] = error
        }
    }

    func finishCreatePr(_ project: String, url: String?, error: String?) {
        clearTimeout("createPr", project)
        creatingPr.remove(project)
        if let url {
            Haptics.success()
            createdPrURL[project] = url
            load(project)
        } else if let error {
            prError[project] = error
        }
    }

    func finishPull(_ project: String, error: String?) {
        clearTimeout("pull", project)
        pulling.remove(project)
        let pushes = pushAfterPull(project, pulled: error == nil)
        // A pull that went through but left conflicts says so itself ("Pulled,
        // but…"), so it isn't called a failure and the new state is fetched.
        if let error, error.hasPrefix("Pulled") {
            opError[project] = GitOpError(title: "Pulled with conflicts", message: error, conflicts: .landed)
        } else if let error, let stopped = GitOpError.pullStopped(error) {
            opError[project] = stopped
        } else if let error {
            opError[project] = GitOpError(title: "Pull failed", message: error)
        } else if !pushes {
            announce(project, "Pulled")
        }
        // A failed one too: one that stopped on conflicts left them to work through.
        load(project)
    }

    func finishFetch(_ project: String, error: String?) {
        clearTimeout("fetch", project)
        fetching.remove(project)
        if let error {
            opError[project] = GitOpError(title: "Fetch failed", message: error)
        } else {
            announce(project, "Fetched")
            load(project)
        }
    }

    /// Show a finished op's notice. One with a button stays up for 10s, as the
    /// desktop's toast does, so there's time to reach it.
    func announce(_ project: String, _ text: String, detail: String? = nil, discardedCopy: String? = nil,
                  next: GitNextStep? = nil) {
        Haptics.success()
        AccessibilityNotification.Announcement([text, detail].compactMap { $0 }.joined(separator: ". ")).post()
        let shown = GitNotice(text: text, detail: detail, discardedCopy: discardedCopy, next: next)
        notice[project] = shown
        noticeExpiry[project]?.cancel()
        let expiry = DispatchWorkItem { [weak self] in self?.notice[project] = nil }
        noticeExpiry[project] = expiry
        DispatchQueue.main.asyncAfter(deadline: .now() + shown.seconds, execute: expiry)
    }

    func dismissNotice(_ project: String) {
        noticeExpiry[project]?.cancel()
        noticeExpiry[project] = nil
        notice[project] = nil
    }

    func finishAutoPullUndo(_ project: String, error: String?) {
        clearTimeout("autoPullUndo", project)
        undoingAutoPull.remove(project)
        if let error { opError[project] = GitOpError(title: "Couldn't undo the auto pull", message: error) } else { load(project) }
    }

    func applyBranches(_ project: String, current: String, branches: [GitBranch], error: String?) {
        clearTimeout("branches", project)
        branchesLoading.remove(project)
        if let error {
            branchError[project] = error
        } else {
            self.branches[project] = branches
            currentBranch[project] = current
            branchError[project] = nil
            if client?.hostFeatures.contains(LpmClient.gitBranchPullsFeature) == true {
                client?.requestGitBranchPulls(project: project)
            }
        }
    }

    /// A failed answer keeps the ones shown.
    func applyBranchPulls(_ project: String, _ pulls: [GitBranchPull]?) {
        guard let pulls else { return }
        branchPulls[project] = Dictionary(pulls.map { ($0.branch, $0) }, uniquingKeysWith: { newest, _ in newest })
    }

    func finishCheckout(_ project: String, error: String?) {
        clearTimeout("checkout", project)
        checkingOut[project] = nil
        if let error {
            branchError[project] = error
        } else {
            checkoutTick[project, default: 0] += 1
            forgetBranches(project)
            load(project)
            loadBranches(project)
            client?.requestProjects()
            client?.requestSidebar()
        }
    }

    func finishCreateBranch(_ project: String, error: String?) {
        clearTimeout("createBranch", project)
        creatingBranch.remove(project)
        if let error {
            branchError[project] = error
        } else {
            // create_branch checks the new branch out, so mirror finishCheckout:
            // dismiss the sheet, refresh the snapshot + project list.
            Haptics.success()
            checkoutTick[project, default: 0] += 1
            forgetBranches(project)
            load(project)
            loadBranches(project)
            client?.requestProjects()
            client?.requestSidebar()
        }
    }

    /// The branch list and current branch changed on the Mac: drop the stale copy so
    /// the switch-branch sheet loads them again next time it opens.
    private func forgetBranches(_ project: String) {
        branches[project] = nil
        currentBranch[project] = nil
    }

    func armTimeout(_ op: String, _ project: String, seconds: Double, _ fire: @escaping () -> Void) {
        timeout.arm(op + "\u{0}" + project, seconds: seconds, fire)
    }

    func clearTimeout(_ op: String, _ project: String) {
        timeout.cancel(op + "\u{0}" + project)
    }
}

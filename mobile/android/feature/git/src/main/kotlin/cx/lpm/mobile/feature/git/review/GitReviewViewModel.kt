package cx.lpm.mobile.feature.git.review

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.git.GitChecksStore
import cx.lpm.mobile.core.data.git.GitDiffKey
import cx.lpm.mobile.core.data.git.GitExtrasState
import cx.lpm.mobile.core.data.git.GitExtrasStore
import cx.lpm.mobile.core.data.git.GitOpError
import cx.lpm.mobile.core.data.git.GitState
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.git.PendingCommit
import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.prefs.PreferenceKeys
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.data.terminals.TerminalsState
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.model.AIRetry
import cx.lpm.mobile.core.model.GitAbort
import cx.lpm.mobile.core.model.GitConflictOp
import cx.lpm.mobile.core.model.GitFile
import cx.lpm.mobile.core.model.ReviewComment
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.navigation.GitReviewKey
import cx.lpm.mobile.core.ui.diff.DiffLine
import cx.lpm.mobile.core.ui.diff.ParsedDiff
import cx.lpm.mobile.core.ui.diff.promptDiff
import cx.lpm.mobile.core.ui.picture.ChangedPictures
import cx.lpm.mobile.feature.git.data.CommitDraft
import cx.lpm.mobile.feature.git.data.DiffGapsState
import cx.lpm.mobile.feature.git.data.DiffGapsStore
import cx.lpm.mobile.feature.git.data.ReviewCommentsStore
import cx.lpm.mobile.feature.git.data.ReviewDraftsState
import cx.lpm.mobile.feature.git.data.ReviewDraftsStore
import cx.lpm.mobile.feature.git.di.DiffDispatcher
import cx.lpm.mobile.feature.git.ui.AILimitContext
import cx.lpm.mobile.feature.git.ui.AILimitSource
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/**
 * What the review screen keeps itself, as SwiftUI `@State`; the commit being written
 * lives in [ReviewDraftsStore], so leaving the screen keeps it.
 */
private data class ReviewLocal(
    val folds: Map<ReviewScope, Folds> = emptyMap(),
    // The draft as it stood when the Mac was asked for a message: a reply that lands
    // after the user typed is dropped, so their text wins.
    val draftAtGenerate: String? = null,
    val autoDraftTried: Boolean = false,
    val focus: String? = null,
    val scope: ReviewScope = ReviewScope.Uncommitted
) {
    fun foldsIn(scope: ReviewScope) = folds[scope] ?: Folds()

    fun withFolds(scope: ReviewScope, change: (Folds) -> Folds) =
        copy(folds = folds + (scope to change(foldsIn(scope))))
}

/**
 * A project's uncommitted changes (iOS `GitReviewView`): the snapshot and every
 * file's diff from [GitStore], parsed here off the main thread, the commit form kept
 * in [ReviewDraftsStore], and "Ask agent…" into one of the project's terminals. A
 * [GitReviewKey.focus] file opens expanded, and the screen scrolls to it.
 */
@HiltViewModel(assistedFactory = GitReviewViewModel.Factory::class)
class GitReviewViewModel @AssistedInject constructor(
    @Assisted key: GitReviewKey,
    sessions: MacSessions,
    private val prefs: AppPreferences,
    @DiffDispatcher parseDispatcher: CoroutineDispatcher
) : ViewModel() {
    @AssistedFactory
    interface Factory {
        fun create(key: GitReviewKey): GitReviewViewModel
    }

    private val project = key.project
    private val session = sessions[key.session]
    private val git: GitStore? = session?.store()
    private val terminals: TerminalsStore? = session?.store()
    private val drafts: ReviewDraftsStore? = session?.store()
    private val extras: GitExtrasStore? = session?.store()
    private val checks: GitChecksStore? = session?.store()
    private val keys = mapOf(
        ReviewScope.Uncommitted to project,
        ReviewScope.LastTurn to GitExtrasStore.turnKey(project),
        ReviewScope.Branch to GitExtrasStore.branchKey(project)
    )
    private val local = MutableStateFlow(ReviewLocal())
    private val gaps: DiffGapsStore? = session?.store()
    private val parses = keys.mapValues { (_, key) ->
        DiffParses(viewModelScope, parseDispatcher) { path, fits ->
            gaps?.shown(GitDiffKey(key, path), fits)
        }
    }
    private val scopeKey: String get() = keys.getValue(local.value.scope)

    private val aiLimits = AILimitSource(session, project)

    /** The changed pictures the list shows. */
    val pictures = ChangedPictures(prefs, project) { session }

    /** The project as the projects list names it, for the confirmations. */
    val projectLabel: String
        get() = session?.store<ProjectsStore>()?.state?.value?.projectLabel(project) ?: project

    /** What the commit sheet's strip shows beyond a Claude limit: the accounts, and a pin. */
    val aiLimitContext: StateFlow<AILimitContext> = aiLimits.context(viewModelScope)

    /** The commit sheet's answers to what the look for secrets found. */
    val secrets = SecretCheck(project, extras, drafts)

    /** The commit sheet's answers to a git hook that stopped the commit. */
    val hook = CommitHookCheck(project, git, extras, drafts) { pending(push = false) }

    /** The commit sheet's ticks on one file's changes. */
    val picking = CommitPicking(project, git, extras, drafts, parseDispatcher)

    /** The comments on the changes' lines, and sending them to an agent. */
    val comments = ReviewCommenting(
        project,
        key.terminal,
        session?.store<ReviewCommentsStore>(),
        git,
        terminals,
        prefs
    )
    private val wraps: Boolean get() = prefs.bool(PreferenceKeys.GIT_REVIEW_WRAP) ?: true
    private val hidesWhitespace: Boolean
        get() = prefs.bool(PreferenceKeys.GIT_REVIEW_HIDE_WHITESPACE) ?: false

    // Whether long lines wrap, and whether whitespace changes are hidden.
    private val diffLook = prefs.data.map { wraps to hidesWhitespace }.distinctUntilChanged()

    private val away = session?.state?.map { it.away }?.distinctUntilChanged() ?: flowOf(false)

    private val draft: CommitDraft get() = drafts?.state?.value?.draft(project) ?: CommitDraft()

    val uiState: StateFlow<GitReviewUiState> = combine(
        combine(
            git?.state ?: flowOf(GitState()),
            drafts?.state ?: flowOf(ReviewDraftsState()),
            extras?.state ?: flowOf(GitExtrasState())
        ) { g, d, e -> Triple(g, d, e) },
        combine(
            terminals?.state ?: flowOf(TerminalsState()),
            checks?.state?.map { c ->
                c.results[project]?.pr?.let { OpenPullRequest(it.number, it.url) }
            }
                ?.distinctUntilChanged() ?: flowOf(null)
        ) { t, pr -> t to pr },
        combine(local, comments.view, gaps?.state ?: flowOf(DiffGapsState()), ::Triple),
        combine(
            parses.map { (scope, each) ->
                combine(each.parsed, each.quiet) { parsed, quiet -> scope to (parsed to quiet) }
            }
        ) { it.toMap() },
        combine(diffLook, away, ::Pair)
    ) { (g, d, e), (t, pr), (l, c, gaps), p, (look, away) ->
        val (wrap, hides) = look
        val parsed = p.mapValues { it.value.first }
        val quiet = if (hides) p[l.scope]?.second.orEmpty() else emptyMap()
        val additions = ReviewAdditions(c.state.byKey, gaps, quiet)
        build(g, d, e, t, pr, l, c, additions, parsed, wrap, away)
            .copy(hidesWhitespace = hides)
    }
        .stateIn(
            viewModelScope,
            SharingStarted.WhileSubscribed(5_000),
            GitReviewUiState(project = project)
        )

    init {
        git?.let { store ->
            keys.forEach { (scope, key) -> follow(store, key, parses.getValue(scope)) }
            viewModelScope.launch {
                store.state.map { it.commitTick[project] to it.snapshots[project]?.branch }
                    .distinctUntilChanged().drop(1).collect {
                        if (local.value.scope == ReviewScope.Branch) extras?.loadBranch(project)
                    }
            }
            viewModelScope.launch { followTurn(store) }
            viewModelScope.launch { offerOtherScopes(store) }
            viewModelScope.launch {
                store.state.map { it.generatedMessage[project] }.distinctUntilChanged()
                    .filterNotNull().collect { message ->
                        // Changes may be under a pull request sheet that commits too:
                        // only the one that asked takes it.
                        if (local.value.draftAtGenerate == null) return@collect
                        takeGenerated(message)
                        store.consumeGeneratedMessage(project)
                    }
            }
            viewModelScope.launch {
                store.state.map { it.commitTick[project] }.distinctUntilChanged().drop(1).collect {
                    local.update { it.copy(draftAtGenerate = null, autoDraftTried = false) }
                }
            }
            key.focus?.let { focus ->
                viewModelScope.launch {
                    store.state.first { s ->
                        s.snapshots[project]?.files.orEmpty().any { it.path == focus }
                    }
                    local.update {
                        it.withFolds(ReviewScope.Uncommitted) { f ->
                            f.copy(collapsed = f.collapsed + (focus to false))
                        }.copy(focus = focus)
                    }
                }
            }
        }
        // A file changed again since it was viewed opens back up.
        drafts?.let { store ->
            keys.forEach { (scope, key) ->
                viewModelScope.launch {
                    store.state.map { it.changedSinceViewed[key] }.distinctUntilChanged()
                        .filterNotNull()
                        .collect { changed ->
                            local.update {
                                it.withFolds(scope) { f ->
                                    f.copy(collapsed = f.collapsed - changed.keys)
                                }
                            }
                        }
                }
            }
        }
    }

    /** The Last Turn scope keeps up with a turn still going, and hears when it's over. */
    private suspend fun followTurn(store: GitStore) {
        val agents = session?.store<ProjectsStore>()?.state?.map { s ->
            s.projects.firstOrNull { it.name == project }?.statusEntries?.map { it.value }
        } ?: flowOf(null)
        combine(store.state.map { it.changeTick[project] }, agents, ::Pair)
            .distinctUntilChanged().drop(1).collect {
                if (local.value.scope == ReviewScope.LastTurn) extras?.loadTurn(project)
            }
    }

    /** With nothing uncommitted, what the other scopes hold is offered instead. */
    private suspend fun offerOtherScopes(store: GitStore) {
        val state = session?.state ?: return
        combine(store.state, local, state) { g, l, s ->
            g.snapshots[project]?.takeIf {
                l.scope == ReviewScope.Uncommitted && s.isReady &&
                    it.isRepo && it.files.isEmpty() && it.merge == null
            }?.let { it.branch to it.ahead }
        }.distinctUntilChanged().filterNotNull().collect {
            extras?.loadTurn(project)
            extras?.loadBranch(project)
        }
    }

    /** [into] parses the diffs kept under [key], with the gaps opened in them. */
    private fun follow(store: GitStore, key: String, into: DiffParses) {
        fun <T> Map<GitDiffKey, T>.byPath() =
            filterKeys { it.project == key }.mapKeys { it.key.path }
        viewModelScope.launch {
            combine(
                store.state.map { it.diffs.byPath() },
                gaps?.state?.map { it.opened.byPath() } ?: flowOf(emptyMap()),
                ::Pair
            ).distinctUntilChanged().collect { (diffs, opened) -> into.update(diffs, opened) }
        }
    }

    private fun takeGenerated(generated: String) {
        val at = local.value.draftAtGenerate
        if (at != null && draft.message == at) {
            drafts?.updateDraft(project) { it.take(generated) }
        }
        local.update { it.copy(draftAtGenerate = null, autoDraftTried = false) }
    }

    private fun build(
        g: GitState,
        d: ReviewDraftsState,
        e: GitExtrasState,
        t: TerminalsState,
        openPr: OpenPullRequest?,
        l: ReviewLocal,
        c: CommentsView,
        additions: ReviewAdditions,
        parsed: Map<ReviewScope, Map<String, ParsedDiff>>,
        wrap: Boolean,
        away: Boolean
    ): GitReviewUiState {
        val base = uncommittedReviewState(
            project = project,
            g = g,
            d = d,
            e = e,
            terminals = t.terminals[project].orEmpty(),
            folds = l.foldsIn(ReviewScope.Uncommitted),
            listed = l.scope == ReviewScope.Uncommitted,
            focus = l.focus,
            parsed = parsed[ReviewScope.Uncommitted].orEmpty(),
            additions = additions,
            wrap = wrap,
            canDiscardFiles = git?.canDiscardFiles == true,
            canResolveConflicts = git?.canResolveConflicts == true,
            canCommitParts = extras?.canCommitParts == true,
            away = away
        )
        val branch = e.branchScopes[project]
        val ready = base.copy(
            scopes = if (g.snapshots[project]?.isRepo == true) scopes() else emptyList(),
            scope = l.scope,
            turnFiles = e.turns[project]?.files?.size,
            branchFiles = branch?.files?.size,
            branchBase = branch?.base.orEmpty(),
            openPr = openPr,
            comments = comments.bar(c.state, t),
            commentHint = !c.commented,
            projectLabel = projectLabel
        )
        val folds = l.foldsIn(l.scope)
        val shown = parsed[l.scope].orEmpty()
        return when (l.scope) {
            ReviewScope.Uncommitted -> ready

            ReviewScope.LastTurn -> {
                val now = System.currentTimeMillis() / 1_000
                turnReviewState(ready, project, g, d, e, folds, shown, additions, now)
            }

            ReviewScope.Branch ->
                branchReviewState(ready, project, g, d, e, folds, shown, additions)
        }
    }

    /** What the Mac can review; Uncommitted alone needs no switch. */
    private fun scopes(): List<ReviewScope> = buildList {
        add(ReviewScope.Uncommitted)
        if (extras?.canTurnScope == true) add(ReviewScope.LastTurn)
        if (extras?.canBranchScope == true) add(ReviewScope.Branch)
    }

    private fun pending(push: Boolean): PendingCommit {
        val changed = git?.state?.value?.snapshots?.get(project)?.files.orEmpty()
        val (files, picks) = draft.contents(changed)
        return PendingCommit(draft.message.trim(), files, push, picks)
    }

    /**
     * The screen came up: follow the working tree while it's open. The watch only
     * reports changes from here on, so whatever changed since the last snapshot is
     * fetched now.
     */
    fun appear() {
        val store = git ?: return
        store.watch(project)
        store.refreshWatched(project)
    }

    fun disappear() {
        git?.unwatch(project)
    }

    /** Back in the foreground: catch up on what changed meanwhile. */
    fun resume() {
        git?.refreshWatched(project)
    }

    fun load() {
        when (local.value.scope) {
            ReviewScope.Uncommitted -> git?.load(project)
            ReviewScope.LastTurn -> extras?.loadTurn(project)
            ReviewScope.Branch -> extras?.loadBranch(project)
        }
    }

    /** Pull to refresh, held long enough for the spinner to read. */
    suspend fun refresh() {
        load()
        delay(REFRESH_HOLD_MS)
    }

    /** The switch at the top: the other scopes load what the last turn or the branch changed. */
    fun setScope(scope: ReviewScope) {
        local.update { it.copy(scope = scope) }
        if (scope != ReviewScope.Uncommitted) load()
    }

    /** A file came into view: fetch its diff if nothing has yet. */
    fun fileAppeared(path: String) {
        val store = git ?: return
        val key = GitDiffKey(scopeKey, path)
        val s = store.state.value
        if (s.diffs[key] == null && key !in s.diffLoading) store.loadDiff(scopeKey, path)
    }

    fun retryDiff(path: String) {
        git?.loadDiff(scopeKey, path)
    }

    fun toggleSelected(path: String) {
        drafts?.updateDraft(project) { it.toggle(path) }
    }

    /** "Select All" / "Deselect All" in the commit sheet. */
    fun selectAll(selected: Boolean) {
        val paths = git?.state?.value?.snapshots?.get(project)?.files.orEmpty().map { it.path }
        drafts?.updateDraft(project) {
            it.copy(
                deselected = if (selected) emptySet() else paths.toSet(),
                picks = emptyMap(),
                moved = emptySet()
            )
        }
    }

    /** × on the draft over Commit: start the commit over. */
    fun clearDraft() {
        drafts?.clearCommitDraft(project)
    }

    fun toggleCollapsed(path: String) {
        val viewed = git?.state?.value?.isViewed(scopeKey, path) == true
        local.update {
            it.withFolds(it.scope) { f ->
                f.copy(
                    collapsed =
                        f.collapsed + (path to !(f.collapsed[path] ?: viewed))
                )
            }
        }
    }

    /** Marking a file viewed collapses it; unmarking opens it again. */
    fun toggleViewed(path: String) {
        val store = git ?: return
        val key = scopeKey
        val nowViewed = !store.state.value.isViewed(key, path)
        drafts?.toggleViewed(key, path)
        local.update {
            it.withFolds(it.scope) { f ->
                f.copy(
                    collapsed =
                        f.collapsed + (path to nowViewed)
                )
            }
        }
    }

    /** The screen scrolled to the file it opened on. */
    fun focusShown() = local.update { it.copy(focus = null) }

    fun showAll(path: String) = local.update {
        it.withFolds(it.scope) { f -> f.copy(expanded = f.expanded + path) }
    }

    /** "Wrap" in any file's bar: long lines wrap, or scroll sideways, in every file. */
    fun toggleWrap() = prefs.setBool(PreferenceKeys.GIT_REVIEW_WRAP, !wraps)

    /** "Hide Whitespace": lines that only moved sideways show as unchanged, in every diff. */
    fun toggleWhitespace() =
        prefs.setBool(PreferenceKeys.GIT_REVIEW_HIDE_WHITESPACE, !hidesWhitespace)

    fun setMessage(message: String) {
        drafts?.updateDraft(project) { it.copy(message = message) }
    }

    /** "Put mine back": the typed message the Mac's took the place of. */
    fun putMessageBack() {
        drafts?.updateDraft(project) { it.putBack() }
    }

    /** [retry] sends it again after a Claude limit, on another account, agent or model. */
    fun generateMessage(retry: AIRetry? = null) {
        val store = git ?: return
        val asked = pending(push = false)
        if (asked.paths.isEmpty() || project in store.state.value.generatingMessage) return
        local.update { it.copy(draftAtGenerate = draft.message) }
        store.genMessage(project, asked.files, asked.picks, retry)
    }

    fun dismissAILimit() {
        git?.dismissGenLimit(project)
    }

    fun loadClaudeAccounts() = aiLimits.loadAccounts()

    /** For the sheet's line counts, which a screen that shows no diffs hasn't loaded. */
    fun loadMissingDiffs() {
        git?.loadMissingDiffs(project)
    }

    /**
     * The commit sheet came up: with no message yet, the Mac drafts one right away.
     * Once per draft: after a failed try the sheet waits for "Generate message".
     */
    fun commitOpened() {
        if (local.value.autoDraftTried || draft.message.isNotBlank()) return
        if (pending(push = false).paths.isEmpty()) return
        if (project in git?.state?.value?.generatingMessage.orEmpty()) return
        local.update { it.copy(autoDraftTried = true) }
        generateMessage()
    }

    fun commit() {
        extras?.commit(project, pending(push = false))
    }

    fun commitAndPush() {
        extras?.commit(project, pending(push = true))
    }

    fun dismissOpError() {
        git?.dismissOpError(project)
    }

    fun pushAgain(repush: GitOpError.Repush) {
        git?.pushAgain(project, repush)
    }

    /** "Discard Changes…" on one file, once confirmed: Undo follows on the notice. */
    fun discardFile(file: GitFile) {
        git?.discardFile(project, file)
    }

    /** Act on the merge, pull or rebase that stopped on conflicts. */
    fun runConflictOp(op: GitConflictOp) {
        git?.runConflictOp(project, op)
    }

    /** Out of a pull that stopped on conflicts; null on a Mac that can't. */
    val undoPull: (() -> Unit)?
        get() = if (git?.canResolveConflicts == true) {
            { runConflictOp(GitConflictOp.Abort(GitAbort.Pull)) }
        } else {
            null
        }

    /** Undo on a discard's notice: [id] names the copy the Mac kept. */
    fun restoreDiscarded(id: String) {
        git?.restoreDiscarded(project, id)
    }

    fun dismissNotice() {
        git?.dismissNotice(project)
    }

    /** "Ask agent…" about one file: its diff without the file-header noise. */
    fun askContext(path: String): AskContext {
        val result = git?.state?.value?.diffs?.get(GitDiffKey(scopeKey, path))
        val diff = if (result == null || result.binary) "" else promptDiff(result.diff)
        return AskContext(path, diff)
    }

    /** A tap on a gap in a file's diff. The lines put back don't push its end past the cap. */
    fun openGap(row: ReviewRow.Gap) {
        if (uiState.value.rows.none { it is ReviewRow.ShowAll && it.path == row.path }) {
            showAll(row.path)
        }
        gaps?.open(GitDiffKey(scopeKey, row.path), row.gap, row.last)
    }

    /** A tap on a line of [path], in the scope on screen. */
    fun comment(path: String, line: DiffLine): ReviewCommentDraft? =
        comments.start(scopeKey, path, line)

    fun comment(existing: ReviewComment): ReviewCommentDraft = comments.edit(scopeKey, existing)

    /** Hand [prompt] to [terminal]: it goes in once the terminal's screen has seeded. */
    fun sendToAgent(terminal: TerminalInfo, prompt: String) {
        terminals?.recordHistory(project, terminal.id, terminal.label, prompt)
        terminals?.queuePrompt(terminal.id, prompt)
    }

    private companion object {
        const val REFRESH_HOLD_MS = 600L
    }
}

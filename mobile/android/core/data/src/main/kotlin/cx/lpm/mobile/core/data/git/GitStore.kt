package cx.lpm.mobile.core.data.git

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.gitAutoPullUndo
import cx.lpm.mobile.core.data.client.gitCommit
import cx.lpm.mobile.core.data.client.gitCreatePr
import cx.lpm.mobile.core.data.client.gitFetch
import cx.lpm.mobile.core.data.client.gitGenMessage
import cx.lpm.mobile.core.data.client.gitGenPr
import cx.lpm.mobile.core.data.client.gitPull
import cx.lpm.mobile.core.data.client.gitPush
import cx.lpm.mobile.core.data.client.requestGit
import cx.lpm.mobile.core.data.review.noteWin
import cx.lpm.mobile.core.data.session.GenerationTimeout
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.AILimitReply
import cx.lpm.mobile.core.model.AIRetried
import cx.lpm.mobile.core.model.AIRetry
import cx.lpm.mobile.core.model.CommitHookFailure
import cx.lpm.mobile.core.model.CommitPick
import cx.lpm.mobile.core.model.GitConflictOp
import cx.lpm.mobile.core.model.GitDiffResult
import cx.lpm.mobile.core.model.GitFile
import cx.lpm.mobile.core.model.GitSnapshot
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/**
 * Each project's repository snapshot, its diffs and branches, and every Git operation
 * (iOS `GitReviewStore`). Every request arms a timeout so a dropped link can't spin
 * forever; a failure lands in [GitState.opError] (or the sheet's own error).
 */
class GitStore(private val session: MacSession) : SessionStore {
    private val mutable = MutableStateFlow(GitState())
    val state: StateFlow<GitState> = mutable.asStateFlow()

    private val timeout = GenerationTimeout<String>(session.scope)
    private val diffs = GitDiffs(session, mutable, timeout)
    private val branches = GitBranches(session, mutable, timeout) { load(it) }
    private val notices = GitNotices(session.scope, mutable)
    private val discards = GitDiscards(session, mutable, timeout, notices) { load(it) }
    private val conflicts = GitConflicts(
        session,
        mutable,
        timeout,
        notices,
        watched = { it in watching },
        refresh = ::refreshWatched
    )
    private val hooks = GitCommitHooks(mutable)
    private val retries = GitRetries()
    private val repushes = GitRepushes(notices)
    private val changedWork = mutableMapOf<String, Job>()

    // Review screens open: only they prefetch every file's diff with the snapshot.
    private val watching = mutableSetOf<String>()

    // Terminal headers open per project, each following its snapshot (see [follow]).
    private val followers = mutableMapOf<String, Int>()

    // Projects whose next snapshot reconciles the loaded diffs against its stamps.
    private val pendingWatchRefresh = mutableSetOf<String>()

    private val client: LpmClient? get() = session.client

    override fun wire(client: LpmClient) {
        val c = client
        c.onGit = ::applySnapshot
        c.onGitDiff = diffs::apply
        // A whole-batch failure is project resolution only; each file's timeout clears its spinner.
        c.onGitDiffs = { project, entries, error ->
            if (error ==
                null
            ) {
                entries.forEach { diffs.apply(project, it.path, it.result, it.error) }
            }
        }
        c.onGitCommit = { project, error, hook -> finish(GitOpCopy.Commit, project, error, hook) }
        c.onGitPush = { project, error -> finish(GitOpCopy.Push, project, error) }
        c.onGitPull = { project, error -> finish(GitOpCopy.Pull, project, error) }
        c.onGitFetch = { project, error -> finish(GitOpCopy.Fetch, project, error) }
        c.onGitAutoPullUndo = { project, error -> finish(GitOpCopy.UndoAutoPull, project, error) }
        c.onGitGenMessage = ::finishGenMessage
        c.onGitGenPr = ::finishGenPr
        c.onGitCreatePr = ::finishCreatePr
        c.onGitChanged = ::changed
        branches.wire(c)
        discards.wire(c)
        conflicts.wire(c)
    }

    override fun onConnectionReset() = conflicts.onConnectionReset()

    override fun reset() {
        timeout.cancelAll()
        diffs.reset()
        notices.reset()
        repushes.reset()
        conflicts.reset()
        changedWork.values.forEach { it.cancel() }
        changedWork.clear()
        watching.clear()
        followers.clear()
        pendingWatchRefresh.clear()
        mutable.value = GitState()
    }

    /** Load (or refresh) a project's snapshot; a second load while one is out waits. */
    fun load(project: String) {
        if (project in state.value.loading) return
        mutable.update {
            it.copy(
                loading = it.loading + project,
                loadFailed = it.loadFailed - project,
                loadError = it.loadError - project
            )
        }
        client?.requestGit(project)
        arm("git", project, LOAD_TIMEOUT_MS) {
            if (project !in state.value.loading) return@arm
            mutable.update { s ->
                val error = if (s.snapshots[project] == null) {
                    s.loadError + (project to "Couldn't reach your Mac. Pull to refresh.")
                } else {
                    s.loadError
                }
                s.copy(
                    loading = s.loading - project,
                    loadFailed = s.loadFailed + project,
                    loadError = error
                )
            }
        }
    }

    /** A file's diff, coalesced with the others asked for in the same moment. */
    fun loadDiff(project: String, path: String) = diffs.load(project, path)

    /** Fetches the changed files' diffs that aren't here or on their way. */
    fun loadMissingDiffs(project: String) = diffs.prefetch(project)

    /** A diff that arrived for another key (the Branch scope's). */
    fun applyDiff(project: String, path: String, result: GitDiffResult?, error: String?) =
        diffs.apply(project, path, result, error)

    fun refreshDiffs(key: String, files: Set<String>) = diffs.refresh(key, files)

    /** Lets [key]'s diff be asked for again, the answer that came not being the one wanted. */
    fun forgetDiff(key: GitDiffKey) = diffs.forget(key)

    /**
     * The review screen is open: the Mac pushes `git-changed` as the working tree
     * changes (the client re-watches after a reconnect).
     */
    fun watch(project: String) {
        watching += project
        client?.watchGit(project)
    }

    fun unwatch(project: String) {
        watching -= project
        if (project in followers) return
        changedWork.remove(project)?.cancel()
        client?.unwatchGit(project)
    }

    /**
     * A terminal header showing the project's changes: the snapshot follows the
     * working tree while one is open, without the review screen's diff prefetch.
     */
    fun follow(project: String) {
        val count = (followers[project] ?: 0) + 1
        followers[project] = count
        if (count == 1 && project !in watching) client?.watchGit(project)
        load(project)
    }

    fun unfollow(project: String) {
        val count = followers[project] ?: return
        if (count > 1) {
            followers[project] = count - 1
            return
        }
        followers -= project
        if (project in watching) return
        changedWork.remove(project)?.cancel()
        client?.unwatchGit(project)
    }

    /** A `git-changed` push: refresh, a burst collapsed into one. */
    fun changed(project: String) {
        changedWork.remove(project)?.cancel()
        changedWork[project] = session.scope.launch {
            delay(CHANGED_COALESCE_MS)
            changedWork.remove(project)
            refreshWatched(project)
        }
    }

    /** Reload the snapshot, then re-fetch the loaded diffs whose files changed. */
    fun refreshWatched(project: String) {
        mutable.update {
            it.copy(changeTick = it.changeTick + (project to (it.changeTick[project] ?: 0) + 1))
        }
        pendingWatchRefresh += project
        load(project)
    }

    /**
     * [pending] as it was asked for, pushing once it lands if it was going to. A failed
     * push keeps the commit. [skipHooks] only from the hook panel's Commit Without Hooks
     * ([commitWithoutHooks]).
     */
    fun commit(project: String, pending: PendingCommit, skipHooks: Boolean = false) {
        val s = state.value
        if (project in s.committing || (pending.push && project in s.pushing)) return
        hooks.asked(project, pending)
        start(GitOpCopy.Commit, project) {
            it.gitCommit(project, pending.message, pending.files, pending.picks, skipHooks)
        }
    }

    /** The stopped commit with its picked files read again; null once it can't be repeated. */
    fun replaceStopped(project: String, pending: PendingCommit?) = hooks.replace(project, pending)

    fun dismissHookFailure(project: String) = hooks.dismiss(project)

    /** [retry] sends it again after a limit, on another account, agent or model. */
    fun genMessage(
        project: String,
        files: List<String>,
        picks: List<CommitPick> = emptyList(),
        retry: AIRetry? = null
    ) {
        if (project in state.value.generatingMessage) return
        mutable.update {
            it.copy(
                genLimit = it.genLimit - project,
                genRetried = it.genRetried - project,
                generatedMessage = it.generatedMessage - project
            )
        }
        retries.put(GitOp.GenMessage, project, retry)
        start(GitOpCopy.GenMessage, project) {
            it.gitGenMessage(project, files, picks, retry)
        }
    }

    fun pull(project: String) = start(GitOpCopy.Pull, project) { it.gitPull(project) }

    fun push(project: String) = start(GitOpCopy.Push, project) { it.gitPush(project) }

    /** The way on from a commit that is in without its push, which never commits again. */
    fun pushAgain(project: String, repush: GitOpError.Repush) {
        if (project in state.value.pushing || project in state.value.pulling) return
        repushes.begin(project, repush)
        if (repush == GitOpError.Repush.PullFirst) pull(project) else push(project)
    }

    fun fetch(project: String) = start(GitOpCopy.Fetch, project) { it.gitFetch(project) }

    fun undoAutoPull(project: String) = start(GitOpCopy.UndoAutoPull, project) {
        it.gitAutoPullUndo(project)
    }

    fun discardAll(project: String) = discards.discardAll(project)

    /** Whether the Mac discards one file's changes ("Discard Changes…" on a file). */
    val canDiscardFiles: Boolean get() = discards.canDiscardFiles

    /** Discard one file's changes; the notice offers Undo as for [discardAll]. */
    fun discardFile(project: String, file: GitFile) = discards.discardFile(project, file)

    /** Whether the Mac lists a stopped merge's conflicts and works through them. */
    val canResolveConflicts: Boolean get() = conflicts.available

    /** Act on a project's merge, pull or rebase that stopped on conflicts. */
    fun runConflictOp(project: String, op: GitConflictOp) = conflicts.run(project, op)

    /** Undo for a discard: put back the copy the Mac kept ([GitNotice.undo]). */
    fun restoreDiscarded(project: String, id: String) = discards.restore(project, id)

    fun genPr(project: String, retry: AIRetry? = null) {
        if (project in state.value.generatingPr) return
        mutable.update {
            it.copy(prLimit = it.prLimit - project, prRetried = it.prRetried - project)
        }
        retries.put(GitOp.GenPr, project, retry)
        startPr(GitOp.GenPr, project, "Draft generation timed out. Try again.") {
            it.gitGenPr(project, retry)
        }
    }

    fun dismissGenLimit(project: String) =
        mutable.update { it.copy(genLimit = it.genLimit - project) }

    fun dismissPrLimit(project: String) = mutable.update { it.copy(prLimit = it.prLimit - project) }

    fun createPr(
        project: String,
        title: String,
        body: String,
        draft: Boolean,
        closeIssue: Boolean?
    ) = startPr(
        GitOp.CreatePr,
        project,
        "Pull request creation timed out. Try again."
    ) { it.gitCreatePr(project, title, body, draft, closeIssue) }

    fun loadBranches(project: String) = branches.load(project)

    fun checkout(project: String, branch: String, remote: String) =
        branches.checkout(project, branch, remote)

    /** Create a branch off HEAD and check it out; its pull request closes [issue]. */
    fun createBranch(project: String, name: String, issue: Int? = null) =
        branches.create(project, name, issue)

    fun toggleViewed(project: String, path: String) = mutable.update { s ->
        val set = s.viewed[project].orEmpty()
        val next = if (path in set) set - path else set + path
        s.copy(viewed = s.viewed + (project to next))
    }

    fun consumeGeneratedMessage(project: String) =
        mutable.update { it.copy(generatedMessage = it.generatedMessage - project) }

    fun consumePrDraft(project: String) = mutable.update { it.copy(prDraft = it.prDraft - project) }

    fun consumeCreatedPrUrl(project: String) =
        mutable.update { it.copy(createdPrUrl = it.createdPrUrl - project) }

    fun dismissOpError(project: String) = mutable.update { it.copy(opError = it.opError - project) }

    fun dismissPrError(project: String) = mutable.update { it.copy(prError = it.prError - project) }

    fun dismissBranchError(project: String) =
        mutable.update { it.copy(branchError = it.branchError - project) }

    /** A failure from elsewhere (an Auto Commit run) for the project's screen to show. */
    fun showOpError(project: String, error: GitOpError) =
        mutable.update { it.copy(opError = it.opError + (project to error)) }

    private fun applySnapshot(project: String, snapshot: GitSnapshot?, error: String?) {
        timeout.cancel(gitTimeoutKey("git", project))
        if (snapshot == null) {
            mutable.update {
                it.copy(
                    loading = it.loading - project,
                    loadFailed = it.loadFailed + project,
                    loadError =
                        it.loadError + (project to (error ?: "Couldn't read the repository."))
                )
            }
            return
        }
        mutable.update {
            it.copy(
                loading = it.loading - project,
                snapshots = it.snapshots + (project to snapshot),
                loadFailed = it.loadFailed - project,
                loadError = it.loadError - project
            )
        }
        conflicts.applySnapshot(project, snapshot.merge)
        if (pendingWatchRefresh.remove(project)) diffs.reconcile(project)
        if (project in watching) diffs.prefetch(project)
    }

    private fun start(copy: GitOpCopy, project: String, send: (LpmClient) -> Unit) {
        val op = copy.op
        if (project in op.running(state.value)) return
        mutable.update { op.mark(it, project, true).copy(opError = it.opError - project) }
        client?.let(send)
        arm(op.name, project, op.timeoutMs) {
            if (project !in op.running(state.value)) return@arm
            finish(copy, project, copy.timedOutMessage)
        }
    }

    private fun finish(
        copy: GitOpCopy,
        project: String,
        error: String?,
        hook: CommitHookFailure? = null
    ) {
        timeout.cancel(gitTimeoutKey(copy.op.name, project))
        mutable.update { copy.op.mark(it, project, false) }
        if (hook != null) return hooks.stopped(project, hook)
        if (copy == GitOpCopy.Commit && error != null) hooks.failed(project)
        if (copy == GitOpCopy.Commit && project in state.value.commitPushing) {
            return finishCommitBeforePush(project, error)
        }
        if (copy == GitOpCopy.Push && project in state.value.commitPushing) {
            return finishPushAfterCommit(project, error)
        }
        if (copy == GitOpCopy.Push) {
            repushes.end(project)?.let { return finishPushAgain(project, it, error) }
        }
        // A pull that a push waits on, unless that push is the one already out.
        if (copy == GitOpCopy.Pull && project in repushes && project !in state.value.pushing) {
            if (error == null) {
                load(project)
                return push(project)
            }
            repushes.end(project)
        }
        // A pull that went through but left conflicts says so itself ("Pulled,
        // but…"), so it isn't called a failure and the new state is fetched.
        if (copy == GitOpCopy.Pull && error != null && error.startsWith("Pulled")) {
            showOpError(
                project,
                GitOpError(
                    "Pulled with conflicts",
                    error,
                    conflicts = GitOpError.Conflicts.Landed
                )
            )
            load(project)
            return
        }
        if (error != null) {
            val stopped = if (copy == GitOpCopy.Pull) GitOpError.pullStopped(error) else null
            showOpError(project, stopped ?: GitOpError(copy.failed, error))
            // One that stopped on conflicts left them to work through.
            if (copy == GitOpCopy.Pull) load(project)
            return
        }
        copy.done?.let {
            if (copy == GitOpCopy.Push) announcePush(project, it) else announce(project, it)
        }
        if (copy == GitOpCopy.Commit || copy == GitOpCopy.Push) session.noteWin()
        if (copy == GitOpCopy.Commit) {
            mutable.update {
                it.copy(commitTick = it.commitTick + (project to (it.commitTick[project] ?: 0) + 1))
            }
        }
        load(project)
    }

    private fun finishCommitBeforePush(project: String, error: String?) {
        if (error != null) {
            mutable.update { it.copy(commitPushing = it.commitPushing - project) }
            showOpError(project, GitOpError(GitOpCopy.Commit.failed, error))
            return
        }
        load(project)
        push(project)
    }

    private fun finishPushAfterCommit(project: String, error: String?) {
        mutable.update {
            it.copy(
                commitPushing = it.commitPushing - project,
                opError = if (error != null) {
                    it.opError + (project to GitOpError.unpushed(error))
                } else {
                    it.opError
                },
                commitTick = it.commitTick + (project to (it.commitTick[project] ?: 0) + 1)
            )
        }
        if (error == null) {
            session.noteWin()
            announcePush(project, "Committed and pushed")
            load(project)
        }
    }

    private fun finishPushAgain(project: String, done: String, error: String?) {
        if (error != null) return showOpError(project, GitOpError.unpushed(error))
        session.noteWin()
        announcePush(project, done)
        load(project)
    }

    private fun finishGenMessage(
        project: String,
        message: String?,
        error: String?,
        limit: AILimitReply? = null,
        retried: AIRetried? = null
    ) {
        timeout.cancel(gitTimeoutKey(GitOp.GenMessage.name, project))
        mutable.update { GitOp.GenMessage.mark(it, project, false) }
        val retry = retries.take(GitOp.GenMessage, project)
        when {
            message != null -> mutable.update {
                it.copy(
                    genRetried = it.genRetried.with(project, retried ?: retry?.let(AIRetried::of)),
                    generatedMessage = it.generatedMessage + (project to message)
                )
            }

            limit != null -> mutable.update { it.copy(genLimit = it.genLimit + (project to limit)) }

            error != null -> showOpError(project, GitOpError(GitOpCopy.GenMessage.failed, error))
        }
    }

    private fun startPr(op: GitOp, project: String, timedOut: String, send: (LpmClient) -> Unit) {
        if (project in op.running(state.value)) return
        mutable.update { op.mark(it, project, true).copy(prError = it.prError - project) }
        client?.let(send)
        arm(op.name, project, op.timeoutMs) {
            if (project !in op.running(state.value)) return@arm
            mutable.update {
                op.mark(it, project, false).copy(prError = it.prError + (project to timedOut))
            }
        }
    }

    private fun finishGenPr(
        project: String,
        title: String?,
        body: String?,
        error: String?,
        limit: AILimitReply? = null,
        retried: AIRetried? = null
    ) {
        timeout.cancel(gitTimeoutKey(GitOp.GenPr.name, project))
        mutable.update { GitOp.GenPr.mark(it, project, false) }
        val retry = retries.take(GitOp.GenPr, project)
        when {
            title != null && body != null -> mutable.update {
                it.copy(
                    prRetried = it.prRetried.with(project, retried ?: retry?.let(AIRetried::of)),
                    prDraft = it.prDraft + (project to GitPrDraft(title, body))
                )
            }

            limit != null -> mutable.update { it.copy(prLimit = it.prLimit + (project to limit)) }

            error != null -> mutable.update { it.copy(prError = it.prError + (project to error)) }
        }
    }

    private fun finishCreatePr(project: String, url: String?, error: String?) {
        timeout.cancel(gitTimeoutKey(GitOp.CreatePr.name, project))
        mutable.update { GitOp.CreatePr.mark(it, project, false) }
        when {
            url != null -> {
                mutable.update { it.copy(createdPrUrl = it.createdPrUrl + (project to url)) }
                load(project)
            }

            error != null -> mutable.update { it.copy(prError = it.prError + (project to error)) }
        }
    }

    /** A short confirmation on the project's screen ("Pulled", "Branch updated"). */
    fun announce(project: String, text: String, detail: String? = null) =
        notices.show(project, GitNotice(text, detail = detail))

    private fun announcePush(project: String, text: String) {
        val next = session.store<GitChecksStore>()
            .stepAfterPush(project, state.value.snapshots[project])
        notices.show(project, GitNotice(text, next = next))
    }

    /** The button of [project]'s notice was used. */
    fun dismissNotice(project: String) = notices.dismiss(project)

    private fun arm(op: String, project: String, millis: Long, fire: () -> Unit) =
        timeout.arm(gitTimeoutKey(op, project), millis, fire)

    private companion object {
        const val LOAD_TIMEOUT_MS = 25_000L
        const val CHANGED_COALESCE_MS = 500L
    }
}

/** One op's timeout key for one project. */
internal fun gitTimeoutKey(op: String, project: String) = op + "\u0000" + project

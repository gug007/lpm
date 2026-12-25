package cx.lpm.mobile.core.data.git

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.actOnPr
import cx.lpm.mobile.core.data.client.requestPr
import cx.lpm.mobile.core.data.client.requestPrReviewRequests
import cx.lpm.mobile.core.data.client.setPrReviewers
import cx.lpm.mobile.core.data.client.submitPrReview
import cx.lpm.mobile.core.data.session.GenerationTimeout
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.GitSnapshot
import cx.lpm.mobile.core.model.PrBranchPull
import cx.lpm.mobile.core.model.PrDetails
import cx.lpm.mobile.core.model.PrDiscussion
import cx.lpm.mobile.core.model.PrFile
import cx.lpm.mobile.core.model.PrKey
import cx.lpm.mobile.core.model.PrLineNote
import cx.lpm.mobile.core.model.PrReviewDraft
import cx.lpm.mobile.core.model.PrReviewerChoices
import cx.lpm.mobile.core.model.PrVerdict
import cx.lpm.mobile.core.model.WaitingPr
import cx.lpm.mobile.core.protocol.Inbound
import cx.lpm.mobile.core.protocol.PrDetailsReply
import cx.lpm.mobile.core.protocol.PrFilesReply
import cx.lpm.mobile.core.protocol.PrReply
import cx.lpm.mobile.core.protocol.PrReviewersReply
import cx.lpm.mobile.core.protocol.PrSetReviewersReply
import cx.lpm.mobile.core.protocol.PrSubmitReply
import cx.lpm.mobile.core.protocol.PrUpdateBranchReply
import cx.lpm.mobile.core.protocol.PrWaitingReply
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

/** [PrReviewStore]'s state (iOS `PrReviewStore`'s properties). */
data class PrReviewState(
    val waiting: Map<String, List<WaitingPr>> = emptyMap(),
    val waitingErrors: Map<String, String> = emptyMap(),
    val details: Map<PrKey, PrDetails> = emptyMap(),
    val discussions: Map<PrKey, PrDiscussion> = emptyMap(),
    val detailErrors: Map<PrKey, String> = emptyMap(),
    val files: Map<PrKey, List<PrFile>> = emptyMap(),
    /**
     * The commit `files` are of, which the review is left on: a push in the meantime
     * can't move its notes onto other lines.
     */
    val filesCommit: Map<PrKey, String> = emptyMap(),
    val filesMore: Map<PrKey, Boolean> = emptyMap(),
    val filesErrors: Map<PrKey, String> = emptyMap(),
    /** Pull requests whose files a push changed since Files was last opened here. */
    val newCommits: Set<PrKey> = emptySet(),
    /** The files marked viewed, and what each held then, by path. */
    val viewed: Map<PrKey, Map<String, String>> = emptyMap(),
    /** Notes on lines and the review being written; kept until it's sent. */
    val notes: Map<PrKey, List<PrLineNote>> = emptyMap(),
    val drafts: Map<PrKey, PrReviewDraft> = emptyMap(),
    val submitting: Set<PrKey> = emptySet(),
    val submitErrors: Map<PrKey, String> = emptyMap(),
    /** The last review each pull request got from here, for the screen to close on. */
    val submitted: Map<PrKey, PrVerdict> = emptyMap(),
    val choices: Map<PrKey, PrReviewerChoices> = emptyMap(),
    val choicesErrors: Map<PrKey, String> = emptyMap(),
    val savingReviewers: Set<PrKey> = emptySet(),
    val reviewerErrors: Map<PrKey, String> = emptyMap(),
    /** Reviewer saves that went through, for the sheet to close on until it does. */
    val reviewersSaved: Set<PrKey> = emptySet(),
    val updating: Set<PrKey> = emptySet(),
    val updateErrors: Map<PrKey, String> = emptyMap(),
    /** What the last Update Branch did, by project. */
    val updated: Map<String, String> = emptyMap()
) {
    fun isViewed(key: PrKey, file: PrFile): Boolean =
        viewed[key]?.get(file.path) == contents(key, file)

    /** A push changed [file] after it was marked, which took the mark away. */
    fun changedSinceViewed(key: PrKey, file: PrFile): Boolean =
        viewed[key]?.containsKey(file.path) == true && !isViewed(key, file)

    internal fun contents(key: PrKey, file: PrFile): String =
        file.contents ?: filesCommit[key].orEmpty()
}

/**
 * Reviewing pull requests from the phone (iOS `PrReviewStore`): the ones waiting on you
 * in each project, one opened with its files, discussion and your notes on its lines,
 * the review sent back, and on your own pull request, who reviews it and bringing its
 * base branch in. The Mac asks GitHub through `gh`, so the phone never holds a token.
 */
class PrReviewStore(private val session: MacSession) : SessionStore {
    private val mutable = MutableStateFlow(PrReviewState())
    val state: StateFlow<PrReviewState> = mutable.asStateFlow()

    private val timeout = GenerationTimeout<String>(session.scope)
    private val waitingAsked = mutableMapOf<String, Long>()
    private val detailsAsked = mutableMapOf<PrKey, Long>()
    private val updateFromMenu = mutableSetOf<PrKey>()

    /** The files before the last push, for a note being written on them. */
    private val filesBefore = mutableMapOf<PrKey, Pair<String, List<PrFile>>>()

    private val client: LpmClient? get() = session.client
    private val ready: Boolean get() = session.state.value.isReady

    val available: Boolean
        get() = client?.hostFeatures?.contains(LpmClient.PR_REVIEW_FEATURE) == true

    /** Whether [git]'s repository has pull requests to review here: it's on GitHub. */
    fun canReview(git: GitSnapshot?): Boolean = available && git?.canReviewPrs == true

    override fun wire(client: LpmClient) {
        client.onPrReview = ::apply
    }

    override fun reset() {
        timeout.cancelAll()
        waitingAsked.clear()
        detailsAsked.clear()
        updateFromMenu.clear()
        filesBefore.clear()
        mutable.value = PrReviewState()
    }

    override fun onConnectionReset() {
        timeout.cancelAll()
        detailsAsked.clear()
        updateFromMenu.clear()
        mutable.update {
            it.copy(
                submitErrors = it.submitErrors + it.submitting.associateWith { UNCONFIRMED },
                submitting = emptySet(),
                savingReviewers = emptySet(),
                updating = emptySet()
            )
        }
    }

    /** Asks again at most once a minute unless [fresh], as the CI row does. */
    fun loadWaiting(
        project: String,
        fresh: Boolean = false,
        now: Long = System.currentTimeMillis()
    ) {
        if (!available || !(fresh || due(waitingAsked[project], now))) return
        waitingAsked[project] = now
        client?.requestPrReviewRequests(project)
        timeout.arm("waiting\u0000$project", READ_MS) {
            mutable.update { it.copy(waitingErrors = it.waitingErrors + (project to LATE)) }
        }
    }

    private fun due(asked: Long?, now: Long) = asked == null || now - asked >= AGAIN_MS

    /**
     * Asks again at most once a minute unless [fresh]: its screen comes back from Files and
     * Conversation many times in one review.
     */
    fun load(key: PrKey, fresh: Boolean = false, now: Long = System.currentTimeMillis()) {
        if (!available || !(fresh || due(detailsAsked[key], now))) return
        detailsAsked[key] = now
        mutable.update { it.copy(detailErrors = it.detailErrors - key) }
        ask(PR_REVIEW, key)
    }

    fun loadFiles(key: PrKey) {
        if (!available) return
        mutable.update { it.copy(filesErrors = it.filesErrors - key) }
        ask(PR_FILES, key, WRITE_MS)
    }

    fun toggleViewed(key: PrKey, file: PrFile) = mutable.update { s ->
        val marks = s.viewed[key].orEmpty()
        val next = if (s.isViewed(key, file)) {
            marks - file.path
        } else {
            marks + (file.path to s.contents(key, file))
        }
        s.copy(viewed = s.viewed + (key to next))
    }

    fun openedFiles(key: PrKey) = mutable.update { it.copy(newCommits = it.newCommits - key) }

    /**
     * Keep [note], or take it away when its text is empty. [commit] is the one whose
     * files it was written on, when a push may have changed them since.
     */
    fun setNote(key: PrKey, note: PrLineNote, commit: String? = null) = mutable.update { state ->
        val s = state.copy(submitErrors = state.submitErrors - key)
        val placed = if (commit == null || commit == s.filesCommit[key]) {
            note
        } else {
            filesBefore[key]?.takeIf { it.first == commit }
                ?.let { PrNotePlacing.place(note, it.second, s.files[key].orEmpty()) }
        }
        if (placed == null) {
            return@update if (note.body.isBlank()) s else s.withSummary(key, listOf(note))
        }
        val kept = s.notes[key].orEmpty().filter { it.id != placed.id }
        s.copy(notes = s.notes + (key to if (note.body.isBlank()) kept else kept + placed))
    }

    /**
     * [reply]'s files in place of the ones shown. Notes follow their code; one whose code
     * the push changed goes into the review's summary, so its words are kept.
     */
    private fun PrReviewState.withFiles(key: PrKey, reply: PrFilesReply): PrReviewState {
        val old = files[key]
        val next = copy(
            filesErrors = filesErrors - key,
            files = files + (key to reply.files),
            filesCommit = filesCommit + (key to reply.commit),
            filesMore = filesMore + (key to reply.more)
        )
        if (old == null || filesCommit[key] == reply.commit) return next
        val placed = mutableListOf<PrLineNote>()
        val lost = mutableListOf<PrLineNote>()
        notes[key].orEmpty().forEach { note ->
            val moved = PrNotePlacing.place(note, old, reply.files)
                ?.takeIf { m -> placed.none { it.id == m.id } }
            if (moved != null) placed += moved else lost += note
        }
        return next.copy(notes = notes + (key to placed), newCommits = newCommits + key)
            .withSummary(key, lost)
    }

    private fun PrReviewState.withSummary(key: PrKey, lost: List<PrLineNote>): PrReviewState {
        if (lost.isEmpty()) return this
        val draft = drafts[key] ?: PrReviewDraft()
        val body = (listOf(draft.body) + lost.map { it.inSummary })
            .filter { it.isNotEmpty() }.joinToString("\n\n")
        return copy(drafts = drafts + (key to draft.copy(body = body)))
    }

    fun setDraft(key: PrKey, draft: PrReviewDraft) =
        mutable.update { it.copy(drafts = it.drafts + (key to draft)) }

    fun submit(key: PrKey) {
        val s = state.value
        if (!available || key in s.submitting) return
        if (!ready) {
            mutable.update { it.copy(submitErrors = it.submitErrors + (key to OFFLINE)) }
            return
        }
        val draft = s.drafts[key] ?: PrReviewDraft()
        mutable.update {
            it.copy(submitting = it.submitting + key, submitErrors = it.submitErrors - key)
        }
        client?.submitPrReview(
            key.project,
            key.number,
            draft.verdict.wire,
            draft.body,
            s.filesCommit[key]?.ifEmpty { null } ?: s.details[key]?.headSha.orEmpty(),
            s.notes[key].orEmpty()
        )
        wait(PR_SUBMIT, key, WRITE_MS)
    }

    /** The screen closed on the review it sent. */
    fun consumeSubmitted(key: PrKey) = mutable.update { it.copy(submitted = it.submitted - key) }

    /** The sheet closed on the reviewers it saved. */
    fun consumeReviewersSaved(key: PrKey) =
        mutable.update { it.copy(reviewersSaved = it.reviewersSaved - key) }

    fun loadReviewers(key: PrKey) {
        if (!available) return
        mutable.update { it.copy(choicesErrors = it.choicesErrors - key) }
        ask(PR_REVIEWERS, key)
    }

    fun saveReviewers(key: PrKey, add: List<String>, remove: List<String>) {
        if (!available || key in state.value.savingReviewers) return
        if (!ready) {
            mutable.update { it.copy(reviewerErrors = it.reviewerErrors + (key to OFFLINE)) }
            return
        }
        mutable.update {
            it.copy(
                savingReviewers = it.savingReviewers + key,
                reviewerErrors = it.reviewerErrors - key
            )
        }
        client?.setPrReviewers(key.project, key.number, add, remove)
        wait(PR_SET_REVIEWERS, key, WRITE_MS)
    }

    /**
     * From the Git menu the outcome shows as the project's notice or alert; from the CI
     * sheet, under its button.
     */
    fun updateBranch(key: PrKey, fromMenu: Boolean = false) {
        if (!available || key in state.value.updating) return
        mutable.update { it.copy(updated = it.updated - key.project) }
        if (!ready) {
            if (fromMenu) {
                git.showOpError(key.project, GitOpError(UPDATE_FAILED, OFFLINE))
            } else {
                mutable.update { it.copy(updateErrors = it.updateErrors + (key to OFFLINE)) }
            }
            return
        }
        if (fromMenu) updateFromMenu += key else updateFromMenu -= key
        mutable.update {
            it.copy(updating = it.updating + key, updateErrors = it.updateErrors - key)
        }
        client?.actOnPr(PR_UPDATE_BRANCH, key.project, key.number)
        wait(PR_UPDATE_BRANCH, key, WRITE_MS)
    }

    private fun ask(verb: String, key: PrKey, millis: Long = READ_MS) {
        client?.requestPr(verb, key.project, key.number)
        wait(verb, key, millis)
    }

    private fun wait(verb: String, key: PrKey, millis: Long) {
        timeout.arm(timeoutKey(verb, key), millis) { late(verb, key) }
    }

    private fun late(verb: String, key: PrKey) = apply(
        when (verb) {
            PR_REVIEW -> PrDetailsReply(key.project, key.number, null, null, LATE)
            PR_FILES -> PrFilesReply(key.project, key.number, emptyList(), false, "", LATE)
            PR_SUBMIT -> PrSubmitReply(key.project, key.number, PrVerdict.COMMENT, UNCONFIRMED)
            PR_REVIEWERS -> PrReviewersReply(key.project, key.number, null, LATE)
            PR_SET_REVIEWERS -> PrSetReviewersReply(key.project, key.number, LATE)
            else -> PrUpdateBranchReply(key.project, key.number, false, null, LATE)
        }
    )

    private val git: GitStore get() = session.store()
    private val checks: GitChecksStore get() = session.store()

    fun apply(frame: Inbound) {
        when (frame) {
            is PrWaitingReply -> applyWaiting(frame)
            is PrReply -> applyPr(frame)
            else -> Unit
        }
    }

    private fun applyWaiting(reply: PrWaitingReply) {
        timeout.cancel("waiting\u0000${reply.project}")
        val prs = reply.prs
        mutable.update { s ->
            s.copy(
                waitingErrors = reply.error?.let { s.waitingErrors + (reply.project to it) }
                    ?: (s.waitingErrors - reply.project),
                waiting = if (prs != null) s.waiting + (reply.project to prs) else s.waiting
            )
        }
    }

    private fun applyPr(reply: PrReply) {
        val key = reply.key
        val error = reply.error
        when (reply) {
            is PrDetailsReply -> {
                timeout.cancel(timeoutKey(PR_REVIEW, key))
                if (error != null) detailsAsked -= key
                val pr = reply.pr
                mutable.update { s ->
                    val errors =
                        error?.let { s.detailErrors + (key to it) } ?: (s.detailErrors - key)
                    if (error != null || pr == null) return@update s.copy(detailErrors = errors)
                    val discussion = reply.discussion
                    s.copy(
                        detailErrors = errors,
                        details = s.details + (key to pr),
                        discussions = if (discussion != null) {
                            s.discussions + (key to discussion)
                        } else {
                            s.discussions - key
                        },
                        drafts = if (pr.mine && key !in s.drafts) {
                            s.drafts + (key to PrReviewDraft(PrVerdict.COMMENT))
                        } else {
                            s.drafts
                        }
                    )
                }
                val shown = state.value.filesCommit[key]
                if (pr != null && shown != null && shown != pr.headSha) loadFiles(key)
            }

            is PrFilesReply -> {
                timeout.cancel(timeoutKey(PR_FILES, key))
                if (error != null) {
                    mutable.update { it.copy(filesErrors = it.filesErrors + (key to error)) }
                    return
                }
                val s = state.value
                val old = s.files[key]
                val was = s.filesCommit[key]
                if (old != null && was != null && was != reply.commit) filesBefore[key] = was to old
                mutable.update { it.withFiles(key, reply) }
            }

            is PrSubmitReply -> {
                timeout.cancel(timeoutKey(PR_SUBMIT, key))
                mutable.update { s ->
                    val base = s.copy(submitting = s.submitting - key)
                    if (error != null) {
                        return@update base.copy(submitErrors = s.submitErrors + (key to error))
                    }
                    val left = s.waiting[key.project]?.filter { it.number != key.number }
                    base.copy(
                        submitErrors = s.submitErrors - key,
                        submitted = s.submitted + (key to reply.verdict),
                        notes = s.notes - key,
                        drafts = s.drafts - key,
                        newCommits = s.newCommits - key,
                        waiting = if (left != null) s.waiting + (key.project to left) else s.waiting
                    )
                }
                if (error ==
                    null
                ) {
                    loadWaiting(key.project, fresh = true)
                } else {
                    load(key, fresh = true)
                }
            }

            is PrReviewersReply -> {
                timeout.cancel(timeoutKey(PR_REVIEWERS, key))
                val choices = reply.choices
                mutable.update { s ->
                    s.copy(
                        choicesErrors = error?.let { s.choicesErrors + (key to it) }
                            ?: (s.choicesErrors - key),
                        choices = if (error == null && choices != null) {
                            s.choices + (key to choices)
                        } else {
                            s.choices
                        }
                    )
                }
            }

            is PrSetReviewersReply -> {
                timeout.cancel(timeoutKey(PR_SET_REVIEWERS, key))
                mutable.update { s ->
                    val base = s.copy(savingReviewers = s.savingReviewers - key)
                    if (error != null) {
                        return@update base.copy(reviewerErrors = s.reviewerErrors + (key to error))
                    }
                    base.copy(
                        reviewerErrors = s.reviewerErrors - key,
                        reviewersSaved = s.reviewersSaved + key,
                        choices = s.choices - key
                    )
                }
                if (error == null) checks.load(key.project)
            }

            is PrUpdateBranchReply -> applyUpdate(reply)
        }
    }

    private fun applyUpdate(reply: PrUpdateBranchReply) {
        val key = reply.key
        timeout.cancel(timeoutKey(PR_UPDATE_BRANCH, key))
        val menu = updateFromMenu.remove(key)
        mutable.update { it.copy(updating = it.updating - key) }
        val error = reply.error
        if (error != null) {
            if (menu) {
                git.showOpError(key.project, GitOpError(UPDATE_FAILED, error))
            } else {
                mutable.update { it.copy(updateErrors = it.updateErrors + (key to error)) }
            }
            return
        }
        val base = checks.state.value.results[key.project]?.pr?.merge?.base.orEmpty()
        val pulled = reply.pulled.takeUnless { reply.upToDate }
        if (menu) {
            val into = if (base.isEmpty()) "" else " with $base"
            git.announce(
                key.project,
                if (reply.upToDate) "Already up to date$into" else "Branch updated$into",
                pulled?.text
            )
        } else {
            val from = base.ifEmpty { "its base branch" }
            val text = if (reply.upToDate) {
                "Already up to date with $from."
            } else {
                listOfNotNull(
                    "Brought in the latest changes from $from. Checks run again.",
                    pulled?.text
                ).joinToString(" ")
            }
            mutable.update { it.copy(updated = it.updated + (key.project to text)) }
        }
        if (pulled == PrBranchPull.HERE) git.load(key.project)
        checks.load(key.project)
    }

    private fun timeoutKey(verb: String, key: PrKey) =
        "$verb\u0000${key.project}\u0000${key.number}"

    companion object {
        const val PR_REVIEW = "prReview"
        const val PR_FILES = "prFiles"
        const val PR_SUBMIT = "prSubmitReview"
        const val PR_REVIEWERS = "prReviewers"
        const val PR_SET_REVIEWERS = "prSetReviewers"
        const val PR_UPDATE_BRANCH = "prUpdateBranch"

        const val LATE = "Your Mac didn't answer. Check it's awake and try again."
        const val UNCONFIRMED = "Your Mac didn't say whether your review went through. " +
            "Check the reviewers and conversation above before you send it again."
        const val OFFLINE = "Not connected to your Mac. Try again once it's back."
        const val UPDATE_FAILED = "Couldn't update the branch"

        private const val AGAIN_MS = 55_000L
        private const val READ_MS = 45_000L
        private const val WRITE_MS = 60_000L
    }
}

package cx.lpm.mobile.feature.projects.prreview

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.git.PrReviewState
import cx.lpm.mobile.core.data.git.PrReviewStore
import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.PrDetails
import cx.lpm.mobile.core.model.PrDiscussion
import cx.lpm.mobile.core.model.PrFile
import cx.lpm.mobile.core.model.PrKey
import cx.lpm.mobile.core.model.PrLineNote
import cx.lpm.mobile.core.model.PrReviewDraft
import cx.lpm.mobile.core.model.PrReviewerChoices
import cx.lpm.mobile.core.model.PrVerdict
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.ui.diff.ParsedDiff
import cx.lpm.mobile.core.ui.diff.extension
import cx.lpm.mobile.core.ui.picture.ChangedPictures
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.mapLatest
import kotlinx.coroutines.flow.stateIn

/** One pull request opened for review, its files with your notes, and your review. */
data class PullRequestUiState(
    val ready: Boolean = false,
    val pr: PrDetails? = null,
    val discussion: PrDiscussion? = null,
    val detailError: String? = null,
    /** Null until GitHub answers. */
    val files: List<PrFile>? = null,
    /** The commit they're of. */
    val filesCommit: String = "",
    val filesMore: Boolean = false,
    val filesError: String? = null,
    /** A push changed them since Files was last opened. */
    val newCommits: Boolean = false,
    /** Paths marked viewed, and the ones a push changed after. */
    val viewed: Set<String> = emptySet(),
    val changedSinceViewed: Set<String> = emptySet(),
    val notes: List<PrLineNote> = emptyList(),
    val draft: PrReviewDraft? = null,
    val submitting: Boolean = false,
    val submitError: String? = null,
    /** The review this pull request just got from here, for the screen to close on. */
    val submitted: PrVerdict? = null,
    val choices: PrReviewerChoices? = null,
    val choicesError: String? = null,
    val savingReviewers: Boolean = false,
    val reviewerError: String? = null,
    /** A reviewers change went through, for the sheet to close on. */
    val reviewersSaved: Boolean = false
)

/** Diffs ready to show, and the commit they're of. */
data class ParsedFiles(val commit: String = "", val diffs: Map<String, ParsedDiff> = emptyMap())

/**
 * A pull request under review (iOS `PrReviewScreen`, `PrFilesScreen`,
 * `PrConversationScreen` and `PrReviewersSheet`), from [PrReviewStore].
 */
@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel(assistedFactory = PullRequestViewModel.Factory::class)
class PullRequestViewModel @AssistedInject constructor(
    @Assisted project: String,
    @Assisted number: Int,
    @Assisted sessionKey: SessionKey,
    private val sessions: MacSessions,
    prefs: AppPreferences
) : ViewModel() {
    @AssistedFactory
    interface Factory {
        fun create(project: String, number: Int, session: SessionKey): PullRequestViewModel
    }

    val key = PrKey(project, number)
    private val sessionKey = sessionKey
    private val session: MacSession? get() = sessions[sessionKey]
    private val store: PrReviewStore? get() = session?.store()

    /** The changed pictures the Files screen shows. */
    val pictures = ChangedPictures(prefs, project) { session }

    init {
        // One sent from a screen that was left before its answer would close this one.
        store?.consumeSubmitted(key)
    }

    val uiState: StateFlow<PullRequestUiState> = sessions.session(sessionKey)
        .flatMapLatest { s -> s?.let(::prState) ?: flowOf(PullRequestUiState()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), PullRequestUiState())

    /**
     * Each file's diff parsed off the main thread, by path. Only the Files screen collects
     * it, so the others don't pay for it.
     */
    val parsed: StateFlow<ParsedFiles> = uiState
        .map { it.files.orEmpty() to it.filesCommit }
        .distinctUntilChanged { old, new -> old.first === new.first }
        .mapLatest { (files, commit) ->
            ParsedFiles(
                commit,
                files.filter { it.diff.isNotEmpty() }
                    .associate { it.path to ParsedDiff.parse(it.diff, extension(it.path)) }
            )
        }
        .flowOn(Dispatchers.Default)
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), ParsedFiles())

    private fun prState(s: MacSession) = combine(
        s.store<PrReviewStore>().state,
        s.state
    ) { r, link ->
        PullRequestUiState(
            ready = link.isReady,
            pr = r.details[key],
            discussion = r.discussions[key],
            detailError = r.detailErrors[key],
            files = r.files[key],
            filesCommit = r.filesCommit[key].orEmpty(),
            filesMore = r.filesMore[key] ?: false,
            filesError = r.filesErrors[key],
            newCommits = key in r.newCommits,
            viewed = r.pathsOf { isViewed(key, it) },
            changedSinceViewed = r.pathsOf { changedSinceViewed(key, it) },
            notes = r.notes[key].orEmpty(),
            draft = r.drafts[key],
            submitting = key in r.submitting,
            submitError = r.submitErrors[key],
            submitted = r.submitted[key],
            choices = r.choices[key],
            choicesError = r.choicesErrors[key],
            savingReviewers = key in r.savingReviewers,
            reviewerError = r.reviewerErrors[key],
            reviewersSaved = key in r.reviewersSaved
        )
    }

    private inline fun PrReviewState.pathsOf(test: PrReviewState.(PrFile) -> Boolean): Set<String> =
        files[key].orEmpty().filter { test(it) }.mapTo(mutableSetOf()) { it.path }

    fun toggleViewed(file: PrFile) {
        store?.toggleViewed(key, file)
    }

    /** The screen came up on a live link: the details, and the files once. */
    fun load() {
        store?.load(key)
        if (uiState.value.files == null) store?.loadFiles(key)
    }

    fun reload() {
        store?.load(key, fresh = true)
    }

    fun loadFiles() {
        store?.loadFiles(key)
    }

    fun openedFiles() {
        store?.openedFiles(key)
    }

    /** [commit] is the one the line was shown at. */
    fun setNote(note: PrLineNote, commit: String) {
        store?.setNote(key, note, commit)
    }

    fun setDraft(draft: PrReviewDraft) {
        store?.setDraft(key, draft)
    }

    fun submit() {
        store?.submit(key)
    }

    /** The review went through: the project's confirmation, then the screen closes. */
    fun sent(verdict: PrVerdict) {
        session?.store<GitStore>()?.announce(key.project, "${verdict.submitted} #${key.number}")
        store?.consumeSubmitted(key)
    }

    /** The reviewers change went through and the sheet closes. */
    fun reviewersSaved() {
        store?.consumeReviewersSaved(key)
    }

    fun loadReviewers() {
        store?.loadReviewers(key)
    }

    fun saveReviewers(add: List<String>, remove: List<String>) {
        store?.saveReviewers(key, add, remove)
    }
}

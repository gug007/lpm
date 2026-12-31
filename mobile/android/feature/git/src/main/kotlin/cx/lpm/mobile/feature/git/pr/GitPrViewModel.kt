package cx.lpm.mobile.feature.git.pr

import androidx.compose.runtime.Immutable
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.git.GitAutoStore
import cx.lpm.mobile.core.data.git.GitState
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.AILimitReply
import cx.lpm.mobile.core.model.AIRetried
import cx.lpm.mobile.core.model.AIRetry
import cx.lpm.mobile.core.model.relativeAgo
import cx.lpm.mobile.core.navigation.GitPullRequestKey
import cx.lpm.mobile.feature.git.ui.AILimitContext
import cx.lpm.mobile.feature.git.ui.AILimitSource
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

@Immutable
data class GitPrUiState(
    val title: String = "",
    val body: String = "",
    /** The issue the branch was started from, which the pull request closes. */
    val issue: Int? = null,
    val closeIssue: Boolean = true,
    val asDraft: Boolean = false,
    val generating: Boolean = false,
    /** The Claude limit the last draft stopped at, for the strip above Generate. */
    val aiLimit: AILimitReply? = null,
    /** Who wrote the draft after a limit ("Written on Personal"). */
    val aiRetried: AIRetried? = null,
    val creating: Boolean = false,
    /** Set once the pull request exists: the sheet shows it with Open. */
    val createdUrl: String? = null,
    val error: String? = null,
    /** The changed files a pull request would leave out. */
    val uncommitted: Int = 0,
    /** Why the folder stayed on its branch after "Switch to <base>". */
    val switchError: String? = null,
    /** How long ago the text brought back on opening was written, while it's still there. */
    val draftAge: String? = null
) {
    val canCreate: Boolean get() = title.isNotBlank() && !creating && !generating
}

private data class PrDraft(
    val title: String = "",
    val body: String = "",
    val closeIssue: Boolean = true,
    val asDraft: Boolean = false,
    val createdUrl: String? = null,
    val restoredAt: Long? = null
) {
    val hasText: Boolean get() = title.isNotBlank() || body.isNotBlank()
}

/**
 * "Create Pull Request…" (iOS `GitPrSheet`): a title and description the AI can
 * draft, then Create — which pushes the branch first, so it can take a while.
 */
@HiltViewModel(assistedFactory = GitPrViewModel.Factory::class)
class GitPrViewModel @AssistedInject constructor(
    @Assisted key: GitPullRequestKey,
    sessions: MacSessions,
    private val drafts: PrDrafts,
    private val draftChoice: PrAsDraft
) : ViewModel() {
    @AssistedFactory
    interface Factory {
        fun create(key: GitPullRequestKey): GitPrViewModel
    }

    private val project = key.project
    private val session = sessions[key.session]
    private val git: GitStore? = session?.store()
    private val auto: GitAutoStore? = session?.store()
    private val mac: String? get() = session?.state?.value?.activeMacId
    private val draft = MutableStateFlow(PrDraft(asDraft = draftChoice.on(mac, project)))
    private val aiLimits = AILimitSource(session, project)

    /** Where the text is kept, once the branch it's for is known. */
    private var place: String? = null

    /** What the strip shows beyond a Claude limit: the Mac's accounts, and a pin. */
    val aiLimitContext: StateFlow<AILimitContext> = aiLimits.context(viewModelScope)

    val uiState: StateFlow<GitPrUiState> = combine(
        git?.state ?: flowOf(GitState()),
        draft,
        auto?.state?.map { it.switchError[project] } ?: flowOf(null),
        ::build
    ).stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), GitPrUiState())

    /** The folder went back to the base branch after the merge: the sheet closes. */
    val switched: Flow<Unit> = auto?.state?.map { it.switchedTick[project] }
        ?.distinctUntilChanged()?.drop(1)?.map { } ?: emptyFlow()

    init {
        git?.let { store ->
            viewModelScope.launch {
                store.state.map { it.prDraft[project] }.distinctUntilChanged().filterNotNull()
                    .collect { drafted ->
                        write { it.copy(title = drafted.title, body = drafted.body) }
                        store.consumePrDraft(project)
                    }
            }
            viewModelScope.launch {
                store.state.map { it.createdPrUrl[project] }.distinctUntilChanged().filterNotNull()
                    .collect { url ->
                        draft.update { it.copy(createdUrl = url, restoredAt = null) }
                        place?.let(drafts::clear)
                        store.consumeCreatedPrUrl(project)
                    }
            }
            viewModelScope.launch {
                store.state.map { it.snapshots[project]?.branch }.distinctUntilChanged()
                    .collect(::restore)
            }
        }
    }

    private fun build(g: GitState, d: PrDraft, switchError: String?) = GitPrUiState(
        title = d.title,
        body = d.body,
        issue = g.snapshots[project]?.issue,
        closeIssue = d.closeIssue,
        asDraft = d.asDraft,
        generating = project in g.generatingPr,
        aiLimit = g.prLimit[project],
        aiRetried = g.prRetried[project],
        creating = project in g.creatingPr,
        createdUrl = d.createdUrl,
        error = g.prError[project],
        uncommitted = g.snapshots[project]?.files?.size ?: 0,
        switchError = switchError,
        draftAge = d.restoredAt?.let { relativeAgo(it, drafts.now()) }
    )

    /**
     * What was being written for the branch comes back once the Mac says which it is, and
     * never over what's typed.
     */
    private fun restore(branch: String?) {
        if (branch.isNullOrEmpty() || draft.value.createdUrl != null) return
        val here = PrDrafts.place(mac, project, branch)
        place = here
        if (draft.value.hasText) return
        val kept = drafts.draft(here) ?: return
        draft.update {
            it.copy(title = kept.title, body = kept.body, restoredAt = kept.savedAt)
        }
    }

    private fun write(change: (PrDraft) -> PrDraft) {
        draft.update { d ->
            val written = change(d)
            if (written.hasText) written else written.copy(restoredAt = null)
        }
        val d = draft.value
        if (d.createdUrl == null) place?.let { drafts.save(it, d.title, d.body) }
    }

    fun clearDraft() = write { it.copy(title = "", body = "") }

    /** The sheet is up: the changed files it counts follow the working tree. */
    fun appeared() {
        git?.follow(project)
    }

    fun disappeared() {
        git?.unfollow(project)
    }

    fun dismissSwitchError() {
        auto?.dismissSwitchError(project)
    }

    fun setTitle(title: String) = write { it.copy(title = title) }

    fun setBody(body: String) = write { it.copy(body = body) }

    fun setCloseIssue(on: Boolean) = draft.update { it.copy(closeIssue = on) }

    fun setAsDraft(on: Boolean) = draft.update { it.copy(asDraft = on) }

    /** [retry] sends it again after a Claude limit, on another account, agent or model. */
    fun generate(retry: AIRetry? = null) {
        git?.genPr(project, retry)
    }

    fun dismissAILimit() {
        git?.dismissPrLimit(project)
    }

    fun loadClaudeAccounts() = aiLimits.loadAccounts()

    fun create() {
        val d = draft.value
        val issue = git?.state?.value?.snapshots?.get(project)?.issue
        draftChoice.remember(mac, project, d.asDraft)
        git?.createPr(
            project,
            d.title.trim(),
            d.body,
            d.asDraft,
            d.closeIssue.takeIf { issue != null }
        )
    }

    fun dismissError() {
        git?.dismissPrError(project)
    }
}

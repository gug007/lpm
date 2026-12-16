package cx.lpm.mobile.feature.projects.prreview

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.git.GitNotice
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.git.PrReviewStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.WaitingPr
import cx.lpm.mobile.core.navigation.PrInboxKey
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.stateIn

/** The pull requests waiting on your review in one project. */
data class PrInboxUiState(
    /** The session's link is up, so asking now gets an answer. */
    val ready: Boolean = false,
    /** Null until GitHub answers. */
    val prs: List<WaitingPr>? = null,
    val error: String? = null,
    /** The project's latest confirmation: "Approved #418". */
    val notice: GitNotice? = null
)

/** "Waiting for Your Review" (iOS `PrInboxScreen`), from [PrReviewStore]. */
@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel(assistedFactory = PrInboxViewModel.Factory::class)
class PrInboxViewModel @AssistedInject constructor(
    @Assisted private val key: PrInboxKey,
    private val sessions: MacSessions
) : ViewModel() {
    @AssistedFactory
    interface Factory {
        fun create(key: PrInboxKey): PrInboxViewModel
    }

    private val session: MacSession? get() = sessions[key.session]
    private val project = key.project

    val uiState: StateFlow<PrInboxUiState> = sessions.session(key.session)
        .flatMapLatest { s -> s?.let(::inboxState) ?: flowOf(PrInboxUiState()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), PrInboxUiState())

    private fun inboxState(s: MacSession) = combine(
        s.store<PrReviewStore>().state,
        s.store<GitStore>().state,
        s.state
    ) { review, git, link ->
        PrInboxUiState(
            ready = link.isReady,
            prs = review.waiting[project],
            error = review.waitingErrors[project],
            notice = git.notice[project]
        )
    }

    private var shown = false

    /** The list came up: asked now the first time, at most once a minute on the way back. */
    fun show() {
        load(fresh = !shown)
        shown = true
    }

    fun reload() = load(fresh = true)

    private fun load(fresh: Boolean) {
        session?.store<PrReviewStore>()?.loadWaiting(project, fresh)
    }
}

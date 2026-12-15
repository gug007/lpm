package cx.lpm.mobile.feature.projects.share

import androidx.compose.runtime.Composable
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.data.tabshare.TabShareState
import cx.lpm.mobile.core.data.tabshare.TabShareStore
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.ShareGuest
import cx.lpm.mobile.core.model.ShareKnock
import cx.lpm.mobile.core.model.ShareWaiting
import cx.lpm.mobile.core.model.TabShare
import cx.lpm.mobile.core.model.TerminalInfo
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn

data class ShareUiState(
    val shares: TabShareState = TabShareState(),
    /** How a sentence names the Mac ("Studio Mac", "your Mac"). */
    val macLabel: String = "",
    /** The projects list's names, by project. */
    val projectLabels: Map<String, String> = emptyMap(),
    val connected: Boolean = true
) {
    fun projectLabel(project: String): String = projectLabels[project] ?: project
}

/** What the Share sheet and the cards ask of a session's shares. */
internal interface ShareActions {
    fun copy(share: TabShare)
    fun stop(share: TabShare)
    fun setCanType(share: TabShare, canType: Boolean)
    fun respond(share: TabShare, waiting: ShareWaiting, allow: Boolean, canType: Boolean? = null)
    fun setGuestCanType(share: TabShare, guest: ShareGuest, canType: Boolean)
    fun declineAsk(share: TabShare, guest: ShareGuest)
    fun removeGuest(share: TabShare, guest: ShareGuest)
    fun takeKeyboards(share: TabShare)
}

/** One session's shared tabs, for the Share sheet, the cards and the tab rows' marks. */
@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel(assistedFactory = ShareTabViewModel.Factory::class)
class ShareTabViewModel @AssistedInject constructor(
    @Assisted val session: SessionKey,
    private val sessions: MacSessions
) : ViewModel(),
    ShareActions {
    private val store: TabShareStore? get() = sessions[session]?.store()

    val uiState: StateFlow<ShareUiState> = sessions.session(session)
        .flatMapLatest { s ->
            s?.let {
                combine(
                    it.store<TabShareStore>().state,
                    it.link.views,
                    it.store<ProjectsStore>().state,
                    it.state.map { s -> s.isReady }.distinctUntilChanged()
                ) { shares, view, projects, connected ->
                    ShareUiState(
                        shares = shares,
                        macLabel = view.macLabel,
                        projectLabels = projects.projects.associate { p ->
                            p.name to projects.projectLabel(p.name)
                        },
                        connected = connected
                    )
                }
            } ?: flowOf(ShareUiState())
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), ShareUiState())

    fun open(term: TerminalInfo, project: String) {
        store?.setOpen(term.id)
        store?.start(term, project)
    }

    fun close(term: TerminalInfo) {
        if (store?.state?.value?.openTerminal == term.id) store?.setOpen(null)
    }

    override fun copy(share: TabShare) {
        store?.copy(share)
    }

    override fun stop(share: TabShare) {
        store?.stop(share)
    }

    override fun setCanType(share: TabShare, canType: Boolean) {
        store?.setCanType(share, canType)
    }

    override fun respond(
        share: TabShare,
        waiting: ShareWaiting,
        allow: Boolean,
        canType: Boolean?
    ) {
        store?.respond(share, waiting, allow, canType)
    }

    override fun setGuestCanType(share: TabShare, guest: ShareGuest, canType: Boolean) {
        store?.setGuestCanType(share, guest, canType)
    }

    override fun declineAsk(share: TabShare, guest: ShareGuest) {
        store?.declineAsk(share, guest)
    }

    override fun removeGuest(share: TabShare, guest: ShareGuest) {
        store?.removeGuest(share, guest)
    }

    override fun takeKeyboards(share: TabShare) {
        store?.takeKeyboards(share)
    }

    fun setAside(knock: ShareKnock) {
        store?.setAside(knock)
    }

    @AssistedFactory
    interface Factory {
        fun create(session: SessionKey): ShareTabViewModel
    }
}

@Composable
internal fun shareTabViewModel(session: SessionKey): ShareTabViewModel =
    hiltViewModel<ShareTabViewModel, ShareTabViewModel.Factory>(key = "share-$session") {
        it.create(session)
    }

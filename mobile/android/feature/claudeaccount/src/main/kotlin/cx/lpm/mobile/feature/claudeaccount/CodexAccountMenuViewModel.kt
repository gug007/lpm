package cx.lpm.mobile.feature.claudeaccount

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.codex.CodexAccountsStore
import cx.lpm.mobile.core.data.projects.ProjectsState
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.data.usage.UsageState
import cx.lpm.mobile.core.data.usage.UsageStore
import cx.lpm.mobile.core.model.AccountLimit
import cx.lpm.mobile.core.model.CodexAccounts
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.accountLimits
import cx.lpm.mobile.core.model.codexUsageLine
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import java.time.Clock
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.stateIn

data class CodexAccountMenuUiState(
    /** Null until the Mac first answers `codexAccounts`. */
    val accounts: CodexAccounts? = null,
    val project: Project? = null,
    /** What a copy's parent chooses, which "Same as parent" names. */
    val parentAccount: String? = null,
    /** Each account's "5h 72% · 7d 41%", for those with a current reading. */
    val usage: Map<String, String> = emptyMap(),
    /** The limit an account has reached or is close to. */
    val limits: Map<String, AccountLimit> = emptyMap()
)

/**
 * The project menu's "Codex Account" submenu (iOS `CodexAccountMenu`): which login new
 * Codex sessions in this project use. Signing in and adding accounts stay on the Mac.
 */
@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel(assistedFactory = CodexAccountMenuViewModel.Factory::class)
class CodexAccountMenuViewModel @AssistedInject constructor(
    @Assisted private val project: String,
    @Assisted private val sessionKey: SessionKey,
    private val sessions: MacSessions,
    private val clock: Clock
) : ViewModel() {
    // The menu is built when it opens, so it starts from what the stores hold now
    // rather than an empty frame.
    val uiState: StateFlow<CodexAccountMenuUiState> = sessions.session(sessionKey)
        .flatMapLatest { s -> s?.let(::menuState) ?: flowOf(CodexAccountMenuUiState()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), current())

    private fun menuState(s: MacSession): Flow<CodexAccountMenuUiState> = combine(
        s.store<CodexAccountsStore>().state,
        s.store<ProjectsStore>().state,
        s.store<UsageStore>().state
    ) { accounts, projects, usage -> uiState(accounts, projects, usage) }

    private fun current(): CodexAccountMenuUiState {
        val s = sessions[sessionKey] ?: return CodexAccountMenuUiState()
        return uiState(
            s.store<CodexAccountsStore>().state.value,
            s.store<ProjectsStore>().state.value,
            s.store<UsageStore>().state.value
        )
    }

    private fun uiState(
        accounts: CodexAccounts?,
        projects: ProjectsState,
        usage: UsageState
    ): CodexAccountMenuUiState {
        val live = projects.project(project)
        val now = clock.millis().toDouble()
        return CodexAccountMenuUiState(
            accounts = accounts,
            project = live,
            parentAccount = live?.let(projects::parentProject)?.codexAccount,
            usage = accounts?.accounts.orEmpty().mapNotNull { a ->
                codexUsageLine(usage.snapshot, a.id, now)?.let { a.id to it }
            }.toMap(),
            limits = accountLimits(usage.snapshot, "codex", accounts?.accounts.orEmpty(), now)
        )
    }

    /**
     * Sets [account] unless it is what the project already has; true when it was sent. A
     * project with no parent goes by the main login without a key of its own.
     */
    fun pick(account: String?): Boolean {
        val live = uiState.value.project ?: return false
        val next = account?.takeIf { it.isNotEmpty() || live.isDuplicate }
        if (next == live.codexAccount) return false
        val store = sessions[sessionKey]?.store<CodexAccountsStore>() ?: return false
        store.setCodexAccount(project, next)
        return true
    }

    @AssistedFactory
    interface Factory {
        fun create(project: String, sessionKey: SessionKey): CodexAccountMenuViewModel
    }
}

package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.claude.ClaudeAccountsState
import cx.lpm.mobile.core.data.claude.ClaudeAccountsStore
import cx.lpm.mobile.core.data.conversation.ConversationState
import cx.lpm.mobile.core.data.conversation.ConversationStore
import cx.lpm.mobile.core.data.projects.ProjectsState
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.data.terminals.TerminalsState
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.data.terminals.canSwitchTabAccounts
import cx.lpm.mobile.core.data.terminals.cancelContinue
import cx.lpm.mobile.core.data.terminals.continueAtReset
import cx.lpm.mobile.core.data.terminals.limitStop
import cx.lpm.mobile.core.data.terminals.switchTerminalAccount
import cx.lpm.mobile.core.data.usage.UsageState
import cx.lpm.mobile.core.data.usage.UsageStore
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.ConversationLimit
import cx.lpm.mobile.core.model.ConversationLimitMove
import cx.lpm.mobile.core.model.LimitStop
import cx.lpm.mobile.core.model.agentRow
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import java.time.Clock
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn

/**
 * Where the conversation's tab can carry on after a usage limit ([move], null when it
 * can't move), and whether the conversation ends, its agent idle, on that limit's error
 * card offering an account ([offered]), so the limit bar would only say it again. [stop]:
 * the limit as the Mac lists it, and when the conversation could go on by itself.
 */
data class ConversationLimitState(
    val move: ConversationLimitMove? = null,
    val offered: Boolean = false,
    val stop: LimitStop? = null
)

/** A usage limit's error card: the account it offers and the move it makes. */
@HiltViewModel(assistedFactory = ConversationLimitViewModel.Factory::class)
class ConversationLimitViewModel @AssistedInject constructor(
    @Assisted private val target: ConversationTarget,
    sessions: MacSessions,
    private val clock: Clock
) : ViewModel() {
    @AssistedFactory
    interface Factory {
        fun create(target: ConversationTarget): ConversationLimitViewModel
    }

    private val session = sessions[target.session]
    private val terminals = session?.store<TerminalsStore>()

    val state: StateFlow<ConversationLimitState> = run {
        val session = session
        val terminals = terminals
        if (session == null || terminals == null) {
            MutableStateFlow(ConversationLimitState())
        } else {
            val accounts = session.store<ClaudeAccountsStore>().state
            val usage = session.store<UsageStore>().state
            val conversations = session.store<ConversationStore>().state
            val projects = session.store<ProjectsStore>().state
            combine(
                combine(session.state, terminals.state) { _, t -> t },
                accounts,
                usage,
                conversations,
                projects,
                ::build
            ).stateIn(
                viewModelScope,
                SharingStarted.WhileSubscribed(5_000),
                build(
                    terminals.state.value,
                    accounts.value,
                    usage.value,
                    conversations.value,
                    projects.value
                )
            )
        }
    }

    private fun build(
        t: TerminalsState,
        accounts: ClaudeAccountsState,
        usage: UsageState,
        conversations: ConversationState,
        projects: ProjectsState
    ): ConversationLimitState {
        val now = clock.millis()
        val term = t.terminals[target.project]?.firstOrNull { it.id == target.terminal }
        val move = term?.let {
            ConversationLimit.move(
                it,
                terminals?.canSwitchTabAccounts == true,
                accounts.accounts,
                usage.snapshot,
                now.toDouble()
            )
        }
        val agent = projects.project(target.project)?.let { agentRow(it, target.terminal, now) }
        val idle = agent?.state != AgentState.Working && agent?.state != AgentState.NeedsYou
        val items = conversations.lists[target.terminal]?.items.orEmpty()
        return ConversationLimitState(
            move = move,
            offered = move?.offer != null && idle && ConversationLimit.endsOnLimit(items),
            stop = term?.let { terminals?.limitStop(t, it) }
        )
    }

    fun continueAtReset() {
        terminals?.continueAtReset(state.value.move?.term ?: return)
    }

    fun cancelContinue(continues: LimitStop.Continues) {
        terminals?.cancelContinue(continues)
    }

    /** Continue the conversation on [offer]'s account; false when nothing was sent. */
    fun move(offer: ConversationLimitMove.Offer): Boolean {
        val term = state.value.move?.term ?: return false
        return terminals?.switchTerminalAccount(term, offer.account, offer.label) == true
    }

    /**
     * An error card that reads as a usage limit: the accounts it offers, and their usage,
     * when nothing has read them yet.
     */
    fun readAccounts() {
        val session = session ?: return
        if (terminals?.canSwitchTabAccounts != true) return
        val claude = session.store<ClaudeAccountsStore>()
        if (claude.state.value.accounts == null ||
            session.store<UsageStore>().state.value.snapshot == null
        ) {
            claude.load()
        }
    }
}

/** The conversation's limit card model, shared by the card and the terminal screen's bar. */
@Composable
internal fun conversationLimitViewModel(target: ConversationTarget): ConversationLimitViewModel =
    hiltViewModel<ConversationLimitViewModel, ConversationLimitViewModel.Factory>(
        key = "limit:${target.session}:${target.terminal}",
        creationCallback = { it.create(target) }
    )

/** The conversation ends on a usage limit's error card offering the move the limit bar would. */
@Composable
internal fun conversationLimitOffered(target: ConversationTarget): Boolean {
    val state by conversationLimitViewModel(target).state.collectAsStateWithLifecycle()
    return state.offered
}

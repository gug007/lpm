package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Composable
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.agents.AgentLaunchStore
import cx.lpm.mobile.core.data.client.requestLimits
import cx.lpm.mobile.core.data.conversation.ConversationStore
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.data.usage.UsageStore
import cx.lpm.mobile.core.model.AgentOption
import cx.lpm.mobile.core.model.ConversationMeter
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn

/**
 * What a conversation says beyond its entries: the agent its terminal runs ([provider],
 * "claude", "codex" or "opencode"), how full its context window is, how far into its plan's week the
 * account is, and the Mac's agents, which name Codex's models and every agent's levels.
 */
data class ConversationMeterState(
    val provider: String = "claude",
    val meter: ConversationMeter? = null,
    val weeklyUsed: Double? = null,
    val options: List<AgentOption>? = null
)

/** A conversation's context meter and the names its replies' models go by. */
@HiltViewModel(assistedFactory = ConversationMeterViewModel.Factory::class)
class ConversationMeterViewModel @AssistedInject constructor(
    @Assisted private val target: ConversationTarget,
    sessions: MacSessions
) : ViewModel() {
    @AssistedFactory
    interface Factory {
        fun create(target: ConversationTarget): ConversationMeterViewModel
    }

    private val session = sessions[target.session]
    private val launch = session?.store<AgentLaunchStore>()
    private val usage = session?.store<UsageStore>()

    val state: StateFlow<ConversationMeterState> = run {
        val session = session
        val launch = launch
        val usage = usage
        if (session == null || launch == null || usage == null) {
            MutableStateFlow(ConversationMeterState())
        } else {
            combine(
                session.store<ConversationStore>().state,
                session.store<TerminalsStore>().state,
                usage.state,
                launch.state
            ) { conversations, terminals, limits, agents ->
                val tab = terminals.terminals[target.project]
                    ?.firstOrNull { it.id == target.terminal }
                val provider = tab?.cli?.takeIf { it == "codex" || it == "opencode" } ?: "claude"
                val account = if (provider == "codex") tab?.codexAccount else tab?.claudeAccount
                val meter = conversations.lists[target.terminal]?.usage
                    ?.let { ConversationMeter(it, provider, account) }
                ConversationMeterState(
                    provider = provider,
                    meter = meter,
                    weeklyUsed = meter?.weeklyUsed(limits.snapshot),
                    options = agents.options
                )
            }.stateIn(
                viewModelScope,
                SharingStarted.WhileSubscribed(5_000),
                ConversationMeterState()
            )
        }
    }

    /** Codex's models and every agent's levels go by the names the Mac gives them. */
    fun loadOptions() {
        val launch = launch ?: return
        if (launch.canLaunchAgents && launch.state.value.options == null) launch.loadOptions()
    }

    /** The card came up: it reads the plan's limits when nothing has yet. */
    fun loadLimits() {
        if (usage?.state?.value?.snapshot == null) session?.client?.requestLimits()
    }
}

/** [target]'s meter, one for its conversation and its key bar's ring. */
@Composable
internal fun rememberConversationMeter(target: ConversationTarget): ConversationMeterViewModel =
    hiltViewModel<ConversationMeterViewModel, ConversationMeterViewModel.Factory>(
        key = "meter:${target.session}:${target.terminal}",
        creationCallback = { it.create(target) }
    )

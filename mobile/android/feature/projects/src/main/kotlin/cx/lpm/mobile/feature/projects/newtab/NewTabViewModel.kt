package cx.lpm.mobile.feature.projects.newtab

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.actions.ActionMemory
import cx.lpm.mobile.core.data.actions.ActionsStore
import cx.lpm.mobile.core.data.agents.AgentLaunchStore
import cx.lpm.mobile.core.data.claude.ClaudeAccountsStore
import cx.lpm.mobile.core.data.claude.ClaudeOrgQuestion
import cx.lpm.mobile.core.data.claude.canPickLaunchAccount
import cx.lpm.mobile.core.data.claude.loadLaunchAccounts
import cx.lpm.mobile.core.data.codex.CodexAccountsStore
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.data.usage.UsageStore
import cx.lpm.mobile.core.model.Action
import cx.lpm.mobile.core.model.AgentLaunch
import cx.lpm.mobile.core.model.AgentModeOption
import cx.lpm.mobile.core.model.AgentModelOption
import cx.lpm.mobile.core.model.AgentOption
import cx.lpm.mobile.core.model.LaunchpadOption
import cx.lpm.mobile.core.model.LaunchpadTab
import cx.lpm.mobile.core.model.NewTabAccounts
import cx.lpm.mobile.core.model.NewTabPick
import cx.lpm.mobile.core.model.SessionAccount
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.model.launchpadTabs
import cx.lpm.mobile.core.model.trimmingWhitespace
import cx.lpm.mobile.feature.projects.ActionRunStep
import cx.lpm.mobile.feature.projects.newtab.NewTabPickMemory.Companion.TERMINAL
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import java.time.Clock
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn

data class NewTabUiState(
    /** What the Mac can start; null until it answers. */
    val options: List<AgentOption>? = null,
    /** The Start list after the terminal; null until the Mac says which agents it has. */
    val tabs: List<LaunchpadTab>? = null,
    /** The picked option's id, or [TERMINAL]. */
    val picked: String = TERMINAL,
    /** The model, effort and mode a bare agent starts with. */
    val pick: NewTabPick = NewTabPick(),
    val prompt: String = "",
    /** "Resume a Past Session…" shows: the Mac lists them and the project isn't on SSH. */
    val canResume: Boolean = false,
    /** The project's agents run on its SSH host, whose own versions the Mac can't ask. */
    val remote: Boolean = false,
    /** The accounts the picked option's agent can start on; null where there's no choice. */
    val accounts: NewTabAccounts? = null,
    /** The account picked for this tab alone; null leaves it to the project. */
    val account: SessionAccount? = null,
    val step: ActionRunStep? = null,
    /** The computer the tab opens on. */
    val computer: String = "your computer"
) {
    val option: LaunchpadOption? = tabs?.flatMap { it.options }?.firstOrNull { it.id == picked }

    /** The agent a bare option starts, whose model, effort and mode can be picked. */
    val bareAgent: AgentOption? = option?.takeIf { it.action == null }
        ?.let { o -> options?.firstOrNull { it.id == o.agent } }

    val model: AgentModelOption? get() = bareAgent?.models?.firstOrNull { it.value == pick.model }

    /** The modes the bare agent takes. */
    val modes: List<AgentModeOption> get() = bareAgent?.modes?.takeUnless { remote }.orEmpty()

    /**
     * The picked option's agent when the Mac doesn't have it. An SSH project's runs on its
     * host, which the Mac can't ask.
     */
    val missingAgent: AgentOption? = option?.takeIf { it.startsByName && !remote }
        ?.let { o -> options?.firstOrNull { it.id == o.agent && it.missing != null } }

    /** A remembered agent can't show as picked until the Mac says it still offers it. */
    val awaitingOptions: Boolean get() = options == null && picked != TERMINAL

    val terminalPicked: Boolean get() = !awaitingOptions && option == null
}

/** What the Mac and the project offer a new tab, apart from what's picked. */
private data class Offer(
    val options: List<AgentOption>?,
    val tabs: List<LaunchpadTab>?,
    val canResume: Boolean,
    val remote: Boolean,
    val computer: String?,
    /** By agent. */
    val accounts: Map<String, NewTabAccounts>
)

private data class Picks(
    val picked: String,
    val pick: NewTabPick,
    val prompt: String,
    val account: SessionAccount?,
    val step: ActionRunStep?
)

/**
 * The New Tab sheet (iOS `NewTabSheet`): a plain terminal or the project's actions that
 * open an agent, as the desktop's empty project offers them, with a task for it; a
 * project without such actions offers the agents the Mac can start, each with its model,
 * effort and permission mode. The pick (not the task) is remembered for next time.
 */
@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel(assistedFactory = NewTabViewModel.Factory::class)
class NewTabViewModel @AssistedInject constructor(
    @Assisted private val project: String,
    @Assisted private val sessionKey: SessionKey,
    private val sessions: MacSessions,
    private val memory: NewTabPickMemory,
    private val actionMemory: ActionMemory,
    private val clock: Clock
) : ViewModel() {
    private val picked = MutableStateFlow(memory.loadOption())
    private val pick = MutableStateFlow(memory.load())
    private val prompt = MutableStateFlow("")
    private val account = MutableStateFlow<SessionAccount?>(null)
    private val step = MutableStateFlow<ActionRunStep?>(null)
    private val picks = combine(picked, pick, prompt, account, step, ::Picks)
    private val session: MacSession? get() = sessions[sessionKey]

    val uiState: StateFlow<NewTabUiState> = sessions.session(sessionKey)
        .flatMapLatest { s -> s?.let(::newTabState) ?: picks.map(::idle) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), idle(picks()))

    private fun picks() = Picks(picked.value, pick.value, prompt.value, account.value, step.value)

    private fun idle(p: Picks) = NewTabUiState(
        picked = p.picked,
        pick = p.pick,
        prompt = p.prompt,
        account = p.account,
        step = p.step
    )

    private fun accounts(s: MacSession): Flow<Map<String, NewTabAccounts>> = combine(
        s.store<ProjectsStore>().state,
        s.store<ClaudeAccountsStore>().state,
        s.store<CodexAccountsStore>().state,
        s.store<UsageStore>().state
    ) { projects, claude, codex, usage ->
        val live = projects.project(project)
        if (live == null || !s.canPickLaunchAccount) return@combine emptyMap()
        val parent = projects.parentProject(live)
        val now = clock.millis().toDouble()
        AccountAgents.mapNotNull { agent ->
            NewTabAccounts.of(agent, live, parent, claude.accounts, codex, usage.snapshot, now)
                ?.let { agent to it }
        }.toMap()
    }

    private fun newTabState(s: MacSession): Flow<NewTabUiState> {
        val agents = s.store<AgentLaunchStore>()
        // Apart from the picks, so typing the task doesn't build the Start list again.
        val offer = combine(
            agents.state,
            s.store<ProjectsStore>().state,
            actionMemory.state,
            accounts(s)
        ) { launch, projects, remembered, accounts ->
            val live = projects.project(project)
            val actions = if (agents.canPromptActions) live?.actions.orEmpty() else emptyList()
            Offer(
                options = launch.options,
                tabs = launch.options?.let { options ->
                    launchpadTabs(actions, options) { remembered.lastUsed(project, it) }
                },
                canResume = live != null && agents.canResumeSessions(live),
                remote = live?.isRemote == true,
                computer = s.state.value.activeRecord?.displayName,
                accounts = accounts
            )
        }.distinctUntilChanged()
        return combine(offer, picks) { o, p ->
            val state = idle(p).copy(
                options = o.options,
                tabs = o.tabs,
                canResume = o.canResume,
                remote = o.remote,
                computer = o.computer ?: idle(p).computer
            )
            state.copy(
                pick = fitted(p.pick, state.bareAgent, o.options),
                accounts = state.option?.let { o.accounts[it.agent] }
            )
        }
    }

    /**
     * The model pick follows the bare agent picked: one picked before keeps its model,
     * effort and mode where the Mac still offers them, another starts on its defaults.
     */
    private fun fitted(pick: NewTabPick, agent: AgentOption?, options: List<AgentOption>?) = when {
        options == null -> pick
        agent != null && pick.agent != agent.id -> NewTabPick(agent.id).choosing("", "", agent)
        else -> pick.resolved(options)
    }

    /** The sheet came up: ask what the Mac can start now. */
    fun onAppear() {
        val agents = session?.store<AgentLaunchStore>()
        if (prompt.value.isEmpty()) prompt.value = agents?.keptTask(project).orEmpty()
        agents?.loadOptions()
        session?.loadLaunchAccounts()
    }

    /** Asks again whether the missing agent is there. */
    fun checkAgents() {
        session?.store<AgentLaunchStore>()?.loadOptions()
    }

    /**
     * Installs the picked agent in a tab, where it can be read. The pick and the task stay
     * for when it's there.
     */
    fun install(onSpawn: (TerminalInfo) -> Unit) {
        val option = uiState.value.option ?: return
        memory.saveOption(option.id)
        session?.store<AgentLaunchStore>()
            ?.installAgent(project, option.agent, prompt.value, onSpawn)
    }

    fun pickTerminal() {
        picked.value = TERMINAL
    }

    fun pickOption(option: LaunchpadOption) {
        picked.value = option.id
    }

    fun chooseModel(value: String) {
        val state = uiState.value
        val agent = state.bareAgent ?: return
        pick.value = state.pick.choosing(value, state.pick.effort, agent)
    }

    fun chooseEffort(value: String) {
        pick.value = uiState.value.pick.copy(effort = value)
    }

    fun chooseMode(value: String) {
        pick.value = uiState.value.pick.copy(mode = value)
    }

    /** Pick the account for this tab alone, asking first about one an organization may pay for. */
    fun chooseAccount(id: String) {
        val tool = uiState.value.accounts?.tool ?: return
        val use = { account.value = SessionAccount(tool, id) }
        val session = session
        if (tool != "claude" || session == null) return use()
        val live = session.store<ProjectsStore>().state.value.project(project)
        session.store<ClaudeAccountsStore>()
            .askingFirst(id, live, ClaudeOrgQuestion.Use.Session, use)
    }

    fun setPrompt(text: String) {
        prompt.value = text
    }

    /**
     * Open the tab, remembering the pick, and [onSpawn] opens it once it's there. An
     * action with inputs or a confirmation asks for them first: false until it opens.
     */
    fun open(onSpawn: (TerminalInfo) -> Unit): Boolean {
        val state = uiState.value
        if (state.missingAgent != null) return false
        val option = state.option
        memory.saveOption(option?.id ?: TERMINAL)
        val action = option?.action
        when {
            option == null -> launch(AgentLaunch(), onSpawn)

            action == null -> {
                memory.save(state.pick)
                launch(
                    AgentLaunch(
                        agent = state.pick.agent,
                        model = state.pick.model,
                        effort = state.pick.effort,
                        prompt = task(),
                        mode = if (state.modes.isEmpty()) "" else state.pick.mode,
                        account = state.accounts?.launch(state.account)?.id.orEmpty()
                    ),
                    onSpawn
                )
            }

            action.inputs.isNotEmpty() -> step.value = ActionRunStep.Inputs(action)

            action.confirm -> step.value = ActionRunStep.Confirm(action, emptyMap())

            else -> run(option, action, emptyMap(), onSpawn)
        }
        return step.value == null
    }

    /** The action's inputs are in: its confirmation, or it opens (true). */
    fun submitInputs(values: Map<String, String>, onSpawn: (TerminalInfo) -> Unit): Boolean {
        val inputs = step.value as? ActionRunStep.Inputs ?: return false
        if (inputs.action.confirm) {
            step.value = ActionRunStep.Confirm(inputs.action, values)
            return false
        }
        step.value = null
        uiState.value.option?.let { run(it, inputs.action, values, onSpawn) }
        return true
    }

    fun confirm(onSpawn: (TerminalInfo) -> Unit) {
        val confirm = step.value as? ActionRunStep.Confirm ?: return
        step.value = null
        uiState.value.option?.let { run(it, confirm.action, confirm.values, onSpawn) }
    }

    /** Cancel the inputs or the confirmation, if still showing. */
    fun dismiss(shown: ActionRunStep) {
        step.compareAndSet(shown, null)
    }

    private fun task() = prompt.value.trimmingWhitespace()

    private fun launch(launch: AgentLaunch, onSpawn: (TerminalInfo) -> Unit) {
        val agents = session?.store<AgentLaunchStore>() ?: return
        if (launch.agent.isNotEmpty()) agents.dropKeptTask(project)
        agents.newTerminal(project, launch, onSpawn)
    }

    /**
     * Run the picked action with the task as its agent's first prompt. An item run from
     * a `last-used` split becomes the one it leads with, as on the desktop.
     */
    private fun run(
        option: LaunchpadOption,
        action: Action,
        values: Map<String, String>,
        onSpawn: (TerminalInfo) -> Unit
    ) {
        option.group?.let { group ->
            group.lastUsedKey(action)?.let { actionMemory.rememberChild(project, group.name, it) }
        }
        session?.store<AgentLaunchStore>()?.dropKeptTask(project)
        session?.store<ActionsStore>()?.runAction(
            project,
            action.name,
            values,
            confirmed = true,
            prompt = if (option.takesTask) task() else "",
            account = uiState.value.run { accounts?.launch(account) },
            onSpawn = onSpawn
        )
    }

    @AssistedFactory
    interface Factory {
        fun create(project: String, sessionKey: SessionKey): NewTabViewModel
    }

    private companion object {
        val AccountAgents = listOf("claude", "codex")
    }
}

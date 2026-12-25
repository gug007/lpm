package cx.lpm.mobile.core.data.claude

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.requestClaudeAccounts
import cx.lpm.mobile.core.data.client.requestLimits
import cx.lpm.mobile.core.data.client.requestProjects
import cx.lpm.mobile.core.data.client.setClaudeAccount
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.usage.UsageStore
import cx.lpm.mobile.core.model.CLAUDE_MAIN_LOGIN
import cx.lpm.mobile.core.model.ClaudeAccountChoice
import cx.lpm.mobile.core.model.ClaudeAccounts
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.asksFirst
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

data class ClaudeAccountsState(
    /** Null until the Mac first answers `claudeAccounts`. */
    val accounts: ClaudeAccounts? = null,
    /** What to ask before an account an organization may pay for is used. */
    val question: ClaudeOrgQuestion? = null
)

/**
 * The Mac's Claude logins and where switching stands (iOS `AppModel+ClaudeAccount`):
 * what the Claude Account menu lists and what names and tags the usage rows.
 */
class ClaudeAccountsStore(private val session: MacSession) : SessionStore {
    private val mutable = MutableStateFlow(ClaudeAccountsState())
    val state: StateFlow<ClaudeAccountsState> = mutable.asStateFlow()

    override fun wire(client: LpmClient) {
        client.onClaudeAccounts = { accounts ->
            if (accounts != null) mutable.update { it.copy(accounts = accounts) }
        }
        // A refused choice leaves the optimistic menu showing something the Mac never
        // wrote, so re-ask for the list. Either way the pools may have moved, so the
        // accounts are read again too.
        client.onSetClaudeAccount = { _, error ->
            if (error != null) {
                session.alerts.showError(error)
                session.client?.requestProjects()
            }
            session.client?.requestClaudeAccounts()
        }
    }

    override fun reset() {
        mutable.value = ClaudeAccountsState()
    }

    /**
     * The Mac takes the answer that lets an organization's account take turns
     * (`allowClaudeAccount`).
     */
    val canAllowClaudeAccounts: Boolean
        get() = session.client?.hostFeatures
            ?.contains(LpmClient.ALLOW_CLAUDE_ACCOUNT_FEATURE) == true

    /**
     * Read the accounts the Claude Account menu lists, and the usage readings its rows
     * show when none have arrived yet.
     */
    fun load() {
        session.client?.requestClaudeAccounts()
        if (session.store<UsageStore>().state.value.snapshot == null) {
            session.client?.requestLimits()
        }
    }

    /**
     * Runs [then] once it's fine to put [project] on the account, asking first about one
     * an organization may pay for. True when it ran at once.
     */
    fun askingFirst(
        account: String,
        project: Project?,
        use: ClaudeOrgQuestion.Use,
        then: () -> Unit
    ): Boolean {
        val accounts = state.value.accounts
        val parent = project?.let(session.store<ProjectsStore>().state.value::parentProject)
        if (accounts?.asksFirst(account, project, parent) != true) {
            then()
            return true
        }
        mutable.update {
            it.copy(question = ClaudeOrgQuestion(accounts.label(account), use, then))
        }
        return false
    }

    fun answerQuestion(yes: Boolean) {
        val question = state.value.question ?: return
        mutable.update { it.copy(question = null) }
        if (yes) question.then()
    }

    /**
     * Set which login new Claude sessions in a project use, first confirming `confirm`
     * as the person's own and letting those of them in `allow` take turns, and asking
     * before pinning one an organization may pay for. The menu shows it at once; the
     * projects-changed push replaces it with what the Mac wrote. True when it was sent
     * rather than held for the answer.
     */
    fun setClaudeAccount(
        project: String,
        choice: ClaudeAccountChoice,
        confirm: List<String> = emptyList(),
        allow: List<String> = emptyList()
    ): Boolean {
        if (choice !is ClaudeAccountChoice.Pin) {
            sendClaudeAccount(project, choice, confirm, allow)
            return true
        }
        val live = session.store<ProjectsStore>().state.value.project(project)
        val use = ClaudeOrgQuestion.Use.Project(live?.label ?: project)
        return askingFirst(choice.id.ifEmpty { CLAUDE_MAIN_LOGIN }, live, use) {
            sendClaudeAccount(project, choice, confirm, allow)
        }
    }

    private fun sendClaudeAccount(
        project: String,
        choice: ClaudeAccountChoice,
        confirm: List<String>,
        allow: List<String>
    ) {
        val projects = session.store<ProjectsStore>()
        projects.updateProject(project) { it.withClaude(choice.own(isCopy = it.isDuplicate)) }
        session.client?.setClaudeAccount(project, choice, confirm, allow)
    }
}

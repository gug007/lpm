package cx.lpm.mobile.core.data.codex

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.requestCodexAccounts
import cx.lpm.mobile.core.data.client.requestProjects
import cx.lpm.mobile.core.data.client.setCodexAccount
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.CodexAccounts
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * The Mac's Codex logins (iOS `AppModel+CodexAccount`): what the Codex Account menu lists
 * and what names and tags the usage rows. Null until the Mac first answers
 * `codexAccounts`, and always from one too old to have them.
 */
class CodexAccountsStore(private val session: MacSession) : SessionStore {
    private val mutable = MutableStateFlow<CodexAccounts?>(null)
    val state: StateFlow<CodexAccounts?> = mutable.asStateFlow()

    override fun wire(client: LpmClient) {
        client.onCodexAccounts = { accounts ->
            if (accounts != null) mutable.value = accounts
        }
        // A refused choice leaves the menu showing something the Mac never wrote.
        client.onSetCodexAccount = { _, error ->
            if (error != null) {
                session.alerts.showError(error)
                session.client?.requestProjects()
                load()
            }
        }
    }

    override fun reset() {
        mutable.value = null
    }

    fun load() {
        val client = session.client ?: return
        if (LpmClient.CODEX_ACCOUNTS_FEATURE in client.hostFeatures) client.requestCodexAccounts()
    }

    /**
     * Set which login new Codex sessions in a project use: an account's id, "" for the
     * main login, or null to follow its parent. The menu shows it at once; the
     * projects-changed push replaces it with what the Mac wrote.
     */
    fun setCodexAccount(project: String, account: String?) {
        session.store<ProjectsStore>().updateProject(project) { it.withCodexAccount(account) }
        session.client?.setCodexAccount(project, account)
    }
}

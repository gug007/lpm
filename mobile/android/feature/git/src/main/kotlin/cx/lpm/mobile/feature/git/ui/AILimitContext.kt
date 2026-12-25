package cx.lpm.mobile.feature.git.ui

import androidx.compose.runtime.Immutable
import cx.lpm.mobile.core.data.claude.ClaudeAccountsStore
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.usage.UsageStore
import cx.lpm.mobile.core.model.ClaudeAccounts
import cx.lpm.mobile.core.model.LimitsSnapshot
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn

/**
 * What the strip under a run that stopped at a Claude limit needs beyond the stop: the
 * Mac's accounts for Other with their usage, and whether the project always uses one
 * account.
 */
@Immutable
data class AILimitContext(
    val accounts: ClaudeAccounts? = null,
    val pinned: Boolean = false,
    val usage: LimitsSnapshot? = null
)

/** The Claude accounts and projects of [session], for [project]'s strip. */
internal class AILimitSource(private val session: MacSession?, private val project: String) {
    private val claude: ClaudeAccountsStore? =
        session?.stores?.filterIsInstance<ClaudeAccountsStore>()?.firstOrNull()
    private val projects: ProjectsStore? =
        session?.stores?.filterIsInstance<ProjectsStore>()?.firstOrNull()
    private val usage: UsageStore? =
        session?.stores?.filterIsInstance<UsageStore>()?.firstOrNull()

    fun context(scope: CoroutineScope): StateFlow<AILimitContext> = combine(
        claude?.state?.map { it.accounts } ?: flowOf(null),
        projects?.state?.map { s ->
            val own = s.project(project) ?: return@map false
            own.claude.account != null ||
                (own.claude.followsParent && s.parentProject(own)?.claude?.account != null)
        } ?: flowOf(false),
        usage?.state?.map { it.snapshot } ?: flowOf(null)
    ) { accounts, pinned, usage -> AILimitContext(accounts, pinned, usage) }
        .stateIn(scope, SharingStarted.WhileSubscribed(5_000), AILimitContext())

    /** Read the Mac's accounts, as the strip comes up. */
    fun loadAccounts() {
        claude?.load()
    }
}

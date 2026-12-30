package cx.lpm.mobile.core.data.claude

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.codex.CodexAccountsStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.usage.UsageStore

/** The Mac starts a new tab's agent on the account asked for (`launchAccount`). */
val MacSession.canPickLaunchAccount: Boolean
    get() = client?.hostFeatures?.contains(LpmClient.LAUNCH_ACCOUNT_FEATURE) == true

/** Read what the New Tab sheet offers when nothing else has yet. */
fun MacSession.loadLaunchAccounts() {
    if (!canPickLaunchAccount) return
    val claude = store<ClaudeAccountsStore>()
    val snapshot = store<UsageStore>().state.value.snapshot
    if (claude.state.value.accounts == null || snapshot == null) claude.load()
    val codex = store<CodexAccountsStore>()
    if (codex.state.value == null) codex.load()
}

package cx.lpm.mobile.core.data.terminals

import cx.lpm.mobile.core.data.claude.ClaudeAccountsStore
import cx.lpm.mobile.core.data.claude.ClaudeOrgQuestion
import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.continueAtReset
import cx.lpm.mobile.core.data.client.continueWithModel
import cx.lpm.mobile.core.data.client.dismissLimitStop
import cx.lpm.mobile.core.data.client.queuedRemove
import cx.lpm.mobile.core.data.client.switchTerminalAccount
import cx.lpm.mobile.core.data.mac.KeepAwakeStore
import cx.lpm.mobile.core.data.mac.release
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.model.ClaudeAccountInfo
import cx.lpm.mobile.core.model.LimitStop
import cx.lpm.mobile.core.model.TerminalInfo
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/*
 * The tab menu's Claude Account: continuing a Claude tab's conversation on another of
 * the Mac's accounts, as the desktop's tab menu does.
 */

/** How long a move this phone asked for covers the tab before the Mac lists it. */
private const val ACCOUNT_MOVE_WAIT_MS = 10_000L

/** The Mac moves tabs between Claude accounts (`tabAccount`). */
val TerminalsStore.canSwitchTabAccounts: Boolean
    get() = client?.hostFeatures?.contains(LpmClient.TAB_ACCOUNT_FEATURE) == true

/**
 * Continue the tab's conversation on [account], asking first about one an organization
 * may pay for. The tab is covered at once, and for as long as the Mac lists it moving.
 * False when nothing was sent yet.
 */
fun TerminalsStore.switchTerminalAccount(term: TerminalInfo, account: ClaudeAccountInfo): Boolean =
    switchTerminalAccount(term, account.id, account.label)

fun TerminalsStore.switchTerminalAccount(
    term: TerminalInfo,
    account: String,
    label: String
): Boolean {
    if (!canSwitchTabAccounts || !term.canSwitchAccount || account == term.claudeAccount) {
        return false
    }
    val project = session.store<ProjectsStore>().state.value.project(term.project)
    return session.store<ClaudeAccountsStore>()
        .askingFirst(account, project, ClaudeOrgQuestion.Use.Conversation) {
            moveTerminal(term, account, label)
        }
}

private fun TerminalsStore.moveTerminal(term: TerminalInfo, account: String, label: String) {
    setAccountMove(term.id, label)
    client?.switchTerminalAccount(term.project, term.id, account)
    reloadTerminalsSoon(term.project)
    session.scope.launch {
        delay(ACCOUNT_MOVE_WAIT_MS)
        setAccountMove(term.id, null)
    }
}

/** The tab that took [term]'s place moving to another account, once the project's list shows it. */
fun TerminalsState.movedTab(term: TerminalInfo): TerminalInfo? =
    terminals[term.project]?.firstOrNull { it.switchedFrom == term.id }

/** The account a tab is moving to while it moves: as the Mac lists it, or as this phone just asked. */
fun TerminalsState.accountMove(term: TerminalInfo): String? =
    term.switchingTo ?: accountMoves[term.id]

/** The Mac switches a stopped tab's model or continues it at the reset (`limitWays`). */
private val TerminalsStore.takesLimitWays: Boolean
    get() = client?.hostFeatures?.contains(LpmClient.LIMIT_WAYS_FEATURE) == true

/** The stop a terminal's bar shows: as the Mac lists it, unless put away here. */
fun TerminalsStore.limitStop(state: TerminalsState, term: TerminalInfo): LimitStop? {
    val stop = term.limitStop?.takeIf { it.plain != state.dismissedLimitStops[term.id] }
    return if (takesLimitWays) stop else stop?.plain
}

/**
 * Carry the conversation on with the model the stop names; the Mac drops the stop as the
 * new turn starts.
 */
fun TerminalsStore.continueWithModel(term: TerminalInfo) {
    client?.continueWithModel(term.project, term.id)
}

/**
 * Have the Mac tell Claude to continue once its limit resets, here or in [all] the tabs
 * that limit stopped.
 */
fun TerminalsStore.continueAtReset(term: TerminalInfo, all: Boolean = false) {
    client?.continueAtReset(term.project, term.id, all)
}

fun TerminalsStore.cancelContinue(continues: LimitStop.Continues) {
    client?.queuedRemove(continues.id)
    val others = state.value.terminals.values.flatten()
        .mapNotNull { it.limitStop?.continues }
        .filter { it.id != continues.id }
    session.store<KeepAwakeStore>()
        .release(continues.id, others.map { it.at }, session.env.clock.instant())
}

/** Put the bar away here at once; the Mac drops the stop and lists the tab again. */
fun TerminalsStore.dismissLimitStop(term: TerminalInfo) {
    val stop = term.limitStop ?: return
    setLimitStopDismissed(term.id, stop.plain)
    client?.dismissLimitStop(term.project, term.id)
}

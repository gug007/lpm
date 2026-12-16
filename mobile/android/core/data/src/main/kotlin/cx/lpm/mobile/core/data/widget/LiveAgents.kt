package cx.lpm.mobile.core.data.widget

import cx.lpm.mobile.core.data.agents.AgentDialogState
import cx.lpm.mobile.core.data.link.LinkState
import cx.lpm.mobile.core.data.projects.ProjectsState
import cx.lpm.mobile.core.data.session.SessionState
import cx.lpm.mobile.core.data.terminals.TerminalsState
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.AgentWidgetAsk
import cx.lpm.mobile.core.model.AgentWidgetMac
import cx.lpm.mobile.core.model.agentWidgetRows

/**
 * The live Mac's agents as the widget lists them; null while what's on screen isn't
 * the Mac's live list — a saved copy, a pairing, a link that's down.
 */
fun liveMac(
    state: SessionState,
    link: LinkState,
    projects: ProjectsState,
    terminals: TerminalsState,
    dialogs: AgentDialogState = AgentDialogState()
): AgentWidgetMac? {
    if (!state.isReady || !projects.projectsLoaded || link.listAsOf != null ||
        link.pairing
    ) {
        return null
    }
    val record = state.activeRecord ?: return null
    return AgentWidgetMac(
        id = record.widgetId,
        rows = agentWidgetRows(
            projects.projects,
            terminals.terminalTitles,
            System.currentTimeMillis(),
            ask = { dialogs.widgetAsk(it.terminalId, it.id, it.since) }
        ),
        name = record.displayName
    )
}

/** What the Mac read off [terminal] in the wait that began at [since]. */
fun AgentDialogState.widgetRead(terminal: String?, key: String, since: Long?): AgentDialogRead? =
    terminal?.let { read(it, key) }?.takeIf { it.ts >= (since ?: 0) }

/** What the agent on [terminal] asks, once the Mac has read it and while it's unanswered. */
fun AgentDialogState.widgetAsk(terminal: String?, key: String, since: Long?): AgentWidgetAsk? =
    widgetRead(terminal, key, since)?.takeUnless(::isAnswered)?.let(AgentWidgetAsk::of)

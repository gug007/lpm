package cx.lpm.mobile.feature.projects.list

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.data.projects.canMarkAgentSeen
import cx.lpm.mobile.core.data.projects.canMarkAgentUnread
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.feature.projects.R as ProjectsR

/**
 * What an agent row does besides opening. [archive] is null unless the Mac archives
 * agents; [markSeen] is null while the Mac keeps no finished agents: it would archive
 * them instead. [finishPaused] is null unless the Mac marks a paused agent finished.
 */
@Immutable
class AgentRowActions(
    val archive: ((ProjectAgentRow) -> Unit)? = null,
    val markSeen: ((ProjectAgentRow) -> Unit)? = null,
    val markUnread: (ProjectAgentRow) -> Unit = {},
    val finishPaused: ((ProjectAgentRow) -> Unit)? = null
) {
    /** Whether a long press on [row] has a menu to open. */
    fun hasMenu(row: ProjectAgentRow): Boolean = archive != null || finishes(row)

    fun finishes(row: ProjectAgentRow): Boolean = finishPaused != null && row.pause != null

    fun marksSeen(row: ProjectAgentRow): Boolean = canMarkAgentSeen(row, markSeen != null)

    fun marksUnread(row: ProjectAgentRow): Boolean = canMarkAgentUnread(row, archive != null)
}

/**
 * An agent row's long-press menu: Open, Mark as finished while paused, then for a
 * finished turn Mark as Seen (or Mark as Unread once seen) and Archive. A running or
 * waiting agent offers nothing else: archiving it would hide work still going, or a
 * question still waiting on an answer. A row with no tab has nothing to open.
 */
@Composable
fun AgentRowMenu(
    expanded: Boolean,
    onDismiss: () -> Unit,
    row: ProjectAgentRow,
    onOpen: (() -> Unit)?,
    actions: AgentRowActions,
    modifier: Modifier = Modifier
) {
    ContextMenu(expanded = expanded, onDismissRequest = onDismiss, modifier = modifier) {
        if (onOpen != null) {
            ContextMenuItem(
                title = stringResource(ProjectsR.string.agent_open),
                icon = painterResource(R.drawable.ic_terminal),
                onClick = onOpen
            )
        }
        if (actions.finishes(row)) {
            ContextMenuItem(
                title = stringResource(ProjectsR.string.agent_mark_finished),
                icon = painterResource(R.drawable.ic_check_circle),
                onClick = { actions.finishPaused?.invoke(row) }
            )
        }
        val archive = actions.archive
        if (archive != null && row.state.isFinished) {
            if (actions.marksUnread(row)) {
                ContextMenuItem(
                    title = stringResource(ProjectsR.string.agent_mark_unread),
                    icon = painterResource(R.drawable.ic_mark_email_unread),
                    onClick = { actions.markUnread(row) }
                )
            } else if (actions.marksSeen(row)) {
                ContextMenuItem(
                    title = stringResource(ProjectsR.string.agent_mark_seen),
                    icon = painterResource(R.drawable.ic_drafts),
                    onClick = { actions.markSeen?.invoke(row) }
                )
            }
            ContextMenuItem(
                title = stringResource(ProjectsR.string.agent_archive),
                icon = painterResource(R.drawable.ic_archive),
                onClick = { archive(row) }
            )
        }
    }
}

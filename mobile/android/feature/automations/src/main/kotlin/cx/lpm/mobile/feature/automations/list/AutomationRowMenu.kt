package cx.lpm.mobile.feature.automations.list

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuDivider
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.model.canRunNow
import cx.lpm.mobile.core.model.hasOnOffSwitch
import cx.lpm.mobile.core.model.isStopping
import cx.lpm.mobile.feature.automations.R as AutomationsR

/** What a row's long press offers, in the desktop menu's order. */
@Composable
internal fun AutomationRowMenu(
    row: AutomationRowUi,
    expanded: Boolean,
    onDismiss: () -> Unit,
    actions: AutomationsActions
) {
    val job = row.job
    ContextMenu(expanded = expanded, onDismissRequest = onDismiss) {
        if (job.running) {
            ContextMenuItem(
                title = stringResource(AutomationsR.string.row_stop),
                onClick = { actions.stop(job) },
                icon = painterResource(R.drawable.ic_stop_fill),
                enabled = !job.isStopping
            )
        } else {
            ContextMenuItem(
                title = stringResource(AutomationsR.string.run_now),
                onClick = { actions.run(job) },
                icon = painterResource(R.drawable.ic_play_arrow_fill),
                enabled = job.valid && job.enabled && job.canRunNow
            )
        }
        ContextMenuItem(
            title = stringResource(AutomationsR.string.row_edit),
            onClick = { actions.edit(job) },
            icon = painterResource(R.drawable.ic_edit)
        )
        if (job.valid) {
            ContextMenuItem(
                title = stringResource(AutomationsR.string.row_duplicate),
                onClick = { actions.duplicate(job) },
                icon = painterResource(R.drawable.ic_library_add)
            )
        }
        val switches = job.valid && job.hasOnOffSwitch
        val removable = job.source != "repo"
        if (row.unread || switches || removable) ContextMenuDivider()
        if (row.unread) {
            ContextMenuItem(
                title = stringResource(AutomationsR.string.row_mark_read),
                onClick = { actions.markRead(job) },
                icon = painterResource(R.drawable.ic_drafts)
            )
        }
        row.skip?.let { skip ->
            ContextMenuItem(
                title = stringResource(
                    if (skip.skipped) {
                        AutomationsR.string.row_dont_skip
                    } else {
                        AutomationsR.string.row_skip_next
                    }
                ),
                onClick = { actions.skipNext(job, !skip.skipped) },
                icon = painterResource(
                    if (skip.skipped) R.drawable.ic_undo else R.drawable.ic_skip_next
                ),
                subtitle = skip.time
            )
        }
        if (switches) {
            ContextMenuItem(
                title = stringResource(
                    if (job.enabled) {
                        AutomationsR.string.row_turn_off
                    } else {
                        AutomationsR.string.row_turn_on
                    }
                ),
                onClick = { actions.toggleEnabled(job) },
                icon = painterResource(R.drawable.ic_power_settings_new)
            )
        }
        if (removable) {
            if (row.unread || switches) ContextMenuDivider()
            ContextMenuItem(
                title = stringResource(AutomationsR.string.automation_remove),
                onClick = { actions.remove(job) },
                icon = painterResource(R.drawable.ic_delete),
                destructive = true
            )
        }
    }
}

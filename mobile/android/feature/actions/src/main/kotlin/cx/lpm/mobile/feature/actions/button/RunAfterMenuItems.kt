package cx.lpm.mobile.feature.actions.button

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.disabled
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.model.Action
import cx.lpm.mobile.core.model.RunAfterWait
import cx.lpm.mobile.core.model.choicesText
import cx.lpm.mobile.feature.actions.R as ActionsR

/**
 * The top of an action's menu (iOS `RunAfterMenuItems`): Run After…, or while the
 * action waits, what it waits for with Run Now, Wait for Something Else… and Don't Run.
 */
@Composable
internal fun ColumnScope.RunAfterMenuItems(
    action: Action,
    wait: RunAfterWait?,
    onPick: () -> Unit,
    onRunNow: (RunAfterWait) -> Unit,
    onDontRun: () -> Unit
) {
    val clock = painterResource(R.drawable.ic_schedule)
    if (wait == null) {
        ContextMenuItem(
            title = stringResource(ActionsR.string.run_after_menu),
            onClick = onPick,
            icon = clock
        )
        return
    }
    val detail = listOf(wait.now, action.choicesText(wait.inputValues))
        .filter { it.isNotEmpty() }
        .joinToString(" · ")
    val title = stringResource(ActionsR.string.run_after_runs_after, wait.label)
    // One element, as iOS reads the row: "Runs after CI passes on main, 1 failed".
    val spoken = listOf(title, detail).filter { it.isNotEmpty() }.joinToString(", ")
    ContextMenuItem(
        title = title,
        onClick = {},
        modifier = Modifier.clearAndSetSemantics {
            contentDescription = spoken
            disabled()
        },
        icon = clock,
        subtitle = detail.ifEmpty { null },
        enabled = false
    )
    ContextMenuItem(
        title = stringResource(ActionsR.string.run_after_run_now),
        onClick = { onRunNow(wait) },
        icon = painterResource(R.drawable.ic_play_arrow_fill)
    )
    ContextMenuItem(
        title = stringResource(ActionsR.string.run_after_wait_else),
        onClick = onPick,
        icon = clock
    )
    ContextMenuItem(
        title = stringResource(ActionsR.string.run_after_dont_run),
        onClick = onDontRun,
        icon = painterResource(R.drawable.ic_close)
    )
}

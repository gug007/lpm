package cx.lpm.mobile.feature.terminal.undo

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.core.model.UndoTurnAsk
import cx.lpm.mobile.feature.terminal.R

/**
 * Asks before a turn, or one file of it, is undone, saying what goes back, what stays and
 * the files it changes (the desktop's UndoTurnDialog).
 */
@Composable
internal fun UndoTurnQuestion(ask: UndoTurnAsk, onAnswer: (UndoTurnAsk, Boolean) -> Unit) {
    val plan = ask.plan
    val file = ask.target.file
    LpmAlert(
        title = undoTitle(plan, file),
        message = undoLines(plan, ask.target.prompt, file).joinToString("\n\n"),
        textField = if (file == null && plan.list.isNotEmpty()) {
            { UndoTurnFiles(plan.list, plan.unlisted) }
        } else {
            null
        },
        buttons = listOf(
            AlertButton(
                undoConfirm(plan, file),
                if (plan.applies) AlertRole.Default else AlertRole.Destructive
            ) { onAnswer(ask, true) },
            AlertButton(stringResource(R.string.conversation_cancel), AlertRole.Cancel) {
                onAnswer(ask, false)
            }
        ),
        // After a button has answered, this finds the question gone.
        onDismissRequest = { onAnswer(ask, false) }
    )
}

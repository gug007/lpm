package cx.lpm.mobile.feature.automations.list

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.LpmConfirmationDialog
import cx.lpm.mobile.core.model.AutomationJob
import cx.lpm.mobile.feature.automations.R

/** Asks before an automation is removed from the list, in the editor's words. */
@Composable
internal fun AutomationRemoveQuestion(
    job: AutomationJob,
    onRemove: (copies: Boolean) -> Unit,
    onDismiss: () -> Unit
) {
    LpmConfirmationDialog(
        title = stringResource(R.string.row_remove_title, job.displayName),
        message = stringResource(
            if (job.source == "global") {
                R.string.editor_delete_global
            } else {
                R.string.editor_delete_project
            }
        ),
        buttons = listOfNotNull(
            AlertButton(
                label = stringResource(R.string.editor_delete_confirm),
                role = AlertRole.Destructive,
                onClick = { onRemove(false) }
            ),
            AlertButton(
                label = stringResource(R.string.row_remove_copies),
                role = AlertRole.Destructive,
                onClick = { onRemove(true) }
            ).takeIf { job.duplicate },
            AlertButton(label = stringResource(R.string.cancel), role = AlertRole.Cancel)
        ),
        onDismissRequest = onDismiss
    )
}

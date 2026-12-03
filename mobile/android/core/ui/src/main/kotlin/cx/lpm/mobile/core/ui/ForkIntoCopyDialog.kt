package cx.lpm.mobile.core.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.LpmConfirmationDialog

/** Fork into Copy asks first, as the desktop does. */
@Composable
fun ForkIntoCopyDialog(title: String, onFork: () -> Unit, onDismiss: () -> Unit) {
    LpmConfirmationDialog(
        title = stringResource(R.string.ui_fork_copy_title),
        message = stringResource(R.string.ui_fork_copy_message, title),
        buttons = listOf(
            AlertButton(stringResource(R.string.ui_fork_copy_confirm), onClick = onFork),
            AlertButton(stringResource(R.string.ui_cancel), AlertRole.Cancel)
        ),
        onDismissRequest = onDismiss
    )
}

package cx.lpm.mobile.feature.git.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.feature.git.R

/** Why the project's folder stayed on its branch. */
@Composable
internal fun SwitchErrorAlert(error: String, onDismiss: () -> Unit) = LpmAlert(
    title = stringResource(R.string.git_branch_switch_failed),
    message = error,
    buttons = listOf(AlertButton(stringResource(R.string.ok), AlertRole.Cancel)),
    onDismissRequest = onDismiss
)

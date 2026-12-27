package cx.lpm.mobile.feature.git.branch

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.core.model.joinedWords
import cx.lpm.mobile.feature.git.R

/**
 * The question before a switch to [branch] changes the files [agents] are working on (iOS
 * `BusySwitch`).
 */
@Composable
internal fun BusySwitchAlert(
    branch: String,
    agents: List<String>,
    onSwitch: () -> Unit,
    onDismiss: () -> Unit
) {
    val one = agents.size == 1
    LpmAlert(
        title = stringResource(
            if (one) R.string.git_branch_busy_one else R.string.git_branch_busy_many,
            joinedWords(agents)
        ),
        message = stringResource(
            if (one) {
                R.string.git_branch_busy_one_message
            } else {
                R.string.git_branch_busy_many_message
            },
            branch
        ),
        buttons = listOf(
            AlertButton(stringResource(R.string.cancel), AlertRole.Cancel),
            AlertButton(stringResource(R.string.git_branch_busy_switch), onClick = onSwitch)
        ),
        onDismissRequest = onDismiss
    )
}

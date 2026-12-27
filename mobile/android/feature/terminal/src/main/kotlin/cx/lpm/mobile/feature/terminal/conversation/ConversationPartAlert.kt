package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.feature.terminal.R

/** Says the rest of a cut part didn't come, to be read or to be copied. */
@Composable
internal fun ConversationPartAlert(load: ConversationPartLoad) {
    val failed = load.failed ?: return
    LpmAlert(
        title = stringResource(
            when (failed) {
                PartUse.Show -> R.string.conversation_load_failed
                PartUse.Copy -> R.string.conversation_part_copy_failed
            }
        ),
        message = stringResource(
            when (failed) {
                PartUse.Show -> R.string.conversation_load_failed_detail
                PartUse.Copy -> R.string.conversation_part_copy_failed_detail
            }
        ),
        buttons = listOf(
            AlertButton(stringResource(R.string.conversation_ok), AlertRole.Cancel)
        ),
        onDismissRequest = load::dismissFailure
    )
}

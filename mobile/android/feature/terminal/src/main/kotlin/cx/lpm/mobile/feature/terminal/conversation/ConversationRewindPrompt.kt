package cx.lpm.mobile.feature.terminal.conversation

import androidx.annotation.StringRes
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.core.model.ConversationRewind
import cx.lpm.mobile.feature.terminal.R

/**
 * Asks before going back to before a prompt, saying what that undoes; [onRewind]
 * with `true` restores the files too. The desktop's ConversationRewind.tsx.
 */
@Composable
internal fun ConversationRewindPrompt(
    plan: ConversationRewind.Plan,
    onRewind: (code: Boolean) -> Unit,
    onDismiss: () -> Unit,
    @StringRes title: Int = R.string.conversation_rewind_title
) {
    val cancel = AlertButton(stringResource(R.string.conversation_cancel), AlertRole.Cancel)
    LpmAlert(
        title = stringResource(title),
        message = when {
            plan.changed > 0 && plan.checkpoint != null -> pluralStringResource(
                R.plurals.conversation_rewind_lpm_files,
                plan.changed,
                plan.changed
            )

            plan.changed > 0 -> pluralStringResource(
                R.plurals.conversation_rewind_changed,
                plan.changed,
                plan.changed
            ).let {
                if (plan.ran) stringResource(R.string.conversation_rewind_commands_stay, it) else it
            }

            plan.ran -> stringResource(R.string.conversation_rewind_ran)

            else -> stringResource(R.string.conversation_rewind_unchanged)
        },
        buttons = if (plan.changed > 0) {
            listOf(
                AlertButton(stringResource(R.string.conversation_rewind_both)) { onRewind(true) },
                AlertButton(stringResource(R.string.conversation_rewind_chat)) { onRewind(false) },
                cancel
            )
        } else {
            listOf(
                AlertButton(stringResource(R.string.conversation_rewind)) {
                    onRewind(false)
                },
                cancel
            )
        },
        onDismissRequest = onDismiss
    )
}

/** Why a rewind didn't happen, felt as it shows. */
@Composable
internal fun ConversationRewindFailed(error: String, onDismiss: () -> Unit) {
    val haptics = LocalHapticFeedback.current
    LaunchedEffect(Unit) { haptics.performHapticFeedback(HapticFeedbackType.Reject) }
    LpmAlert(
        title = stringResource(R.string.conversation_rewind_failed),
        message = error,
        buttons = listOf(AlertButton(stringResource(R.string.conversation_ok), AlertRole.Cancel)),
        onDismissRequest = onDismiss
    )
}

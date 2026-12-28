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
        message = plan.files?.let { rewindText(it) } ?: rewindText(plan),
        buttons = if (plan.count > 0) {
            listOf(
                AlertButton(
                    stringResource(R.string.conversation_rewind_both),
                    if (plan.files?.whole == true) AlertRole.Destructive else AlertRole.Default
                ) { onRewind(true) },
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

/** What Claude alone puts back, from its own checkpoints. */
@Composable
private fun rewindText(plan: ConversationRewind.Plan): String = when {
    plan.changed > 0 -> pluralStringResource(
        R.plurals.conversation_rewind_changed,
        plan.changed,
        plan.changed
    ).let {
        if (plan.ran) stringResource(R.string.conversation_rewind_commands_stay, it) else it
    }

    plan.ran -> stringResource(R.string.conversation_rewind_ran)

    else -> stringResource(R.string.conversation_rewind_unchanged)
}

/** What lpm puts back as Claude goes back, and whose changes go with it. */
@Composable
private fun rewindText(files: ConversationRewind.Files): String {
    if (files.count == 0) return stringResource(R.string.conversation_rewind_already_back)
    val text = pluralStringResource(
        if (files.whole) {
            R.plurals.conversation_rewind_every_file
        } else {
            R.plurals.conversation_rewind_lpm_files
        },
        files.count,
        files.count
    )
    if (!files.others) return text
    val others = stringResource(
        if (files.whole) R.string.undo_turn_others_go else R.string.undo_turn_others_stay
    )
    return "$text $others"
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

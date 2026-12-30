package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.lifecycle.compose.collectAsStateWithLifecycle

/**
 * Keeps words of the chat as a to-do of its project; null on a Mac without to-dos. The same
 * one while that holds, so the rows holding it aren't drawn again.
 */
@Composable
internal fun rememberKeepAsTodo(viewModel: ConversationViewModel): ((words: String) -> Unit)? {
    val haptics = LocalHapticFeedback.current
    val keepsTodos by viewModel.keepsTodos.collectAsStateWithLifecycle()
    return remember(viewModel, haptics, keepsTodos) {
        if (!keepsTodos) return@remember null
        { words ->
            if (viewModel.keepAsTodo(words)) {
                haptics.performHapticFeedback(HapticFeedbackType.Confirm)
            }
        }
    }
}

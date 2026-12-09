package cx.lpm.mobile.wear.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback

/** Plays `feedback` once it changes: a tap for success, a buzz for failure. */
@Composable
fun PlayFeedback(feedback: Feedback?) {
    val haptics = LocalHapticFeedback.current
    LaunchedEffect(feedback) {
        val cue = feedback ?: return@LaunchedEffect
        haptics.performHapticFeedback(
            if (cue.success) HapticFeedbackType.Confirm else HapticFeedbackType.Reject
        )
    }
}

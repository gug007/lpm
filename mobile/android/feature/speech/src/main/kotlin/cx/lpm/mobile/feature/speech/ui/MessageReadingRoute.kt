package cx.lpm.mobile.feature.speech.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.structuralEqualityPolicy
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.component.MessageReading
import cx.lpm.mobile.core.designsystem.component.SpokenMark
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.feature.speech.data.ReadAloudResult

/**
 * Reading [markdown] aloud from its message's own button; [sourceId] tells the reader
 * which message is playing. Only the message being read is drawn again as the voice
 * moves, marking the sentence and word it's at.
 */
@Composable
fun rememberMessageReading(
    sourceId: String,
    title: String,
    subtitle: String,
    markdown: String,
    session: SessionKey = SessionKey.Live,
    viewModel: SpeechViewModel = hiltViewModel()
): MessageReading {
    val haptics = LocalHapticFeedback.current
    val state = viewModel.uiState.collectAsStateWithLifecycle()
    val heard by remember(state, sourceId) {
        derivedStateOf(structuralEqualityPolicy()) {
            state.value.takeIf { it.isReading(sourceId) }?.let { Heard(it.mark) }
        }
    }
    val toggle = remember(viewModel, haptics, sourceId, title, subtitle, markdown, session) {
        {
            when (viewModel.toggle(sourceId, title, subtitle, markdown, session)) {
                ReadAloudResult.Started -> haptics.performHapticFeedback(
                    HapticFeedbackType.ContextClick
                )

                ReadAloudResult.NothingToRead -> haptics.performHapticFeedback(
                    HapticFeedbackType.Reject
                )

                ReadAloudResult.Stopped -> Unit
            }
        }
    }
    return MessageReading(reading = heard != null, mark = heard?.mark, toggle = toggle)
}

/** What the voice marks in a message being read; none yet while the Mac renders. */
private data class Heard(val mark: SpokenMark?)

package cx.lpm.mobile.feature.speech.ui

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.runtime.Composable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.structuralEqualityPolicy
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.component.BlockReading
import cx.lpm.mobile.core.designsystem.component.MessageReading
import cx.lpm.mobile.core.designsystem.component.ReadingMode
import cx.lpm.mobile.core.designsystem.component.SpokenMark
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.feature.speech.data.ReadAloudResult
import cx.lpm.mobile.feature.speech.data.SpeechState

/**
 * Reading [markdown] aloud from its message's own button; [sourceId] tells the reader
 * which message is playing. Only the message being read is drawn again as the voice
 * moves, marking the sentence and word it's at; a tap on its words reads on from there.
 * A long press on the button offers the engine and the speed ([ReadAloudMenu]).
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
    val now = rememberHeard(viewModel, sourceId) { Heard(it.readingMode, it.mark, it.followToken) }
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
    val jump = rememberJump(viewModel)
    val menu: @Composable ColumnScope.() -> Unit = remember(viewModel, sourceId, toggle, session) {
        {
            val prefs by viewModel.prefsState.collectAsStateWithLifecycle()
            ReadAloudMenu(
                engine = prefs.engine,
                rate = prefs.rate,
                onEngine = { viewModel.readWith(it, sourceId, session, toggle) },
                onRate = viewModel::setRate
            )
        }
    }
    return MessageReading(
        mode = now?.mode,
        mark = now?.mark,
        toggle = toggle,
        onSpokenTap = jump.takeIf { now != null },
        follow = now?.follow,
        menu = menu
    )
}

/**
 * The block of [sourceId]'s message being spoken, for its highlight, with a tap on its
 * words reading on from there; nothing while it isn't read.
 */
@Composable
fun rememberBlockReading(
    sourceId: String,
    viewModel: SpeechViewModel = hiltViewModel()
): BlockReading? {
    val now = rememberHeard(viewModel, sourceId) { HeardBlock(it.speakingBlock, it.followToken) }
    val jump = rememberJump(viewModel)
    return now?.let { BlockReading(it.block, jump, it.follow) }
}

/** [pick] of the reader's state while [sourceId] is read, drawn again only when it changes. */
@Composable
private fun <T> rememberHeard(
    viewModel: SpeechViewModel,
    sourceId: String,
    pick: (SpeechState) -> T
): T? {
    val state = viewModel.uiState.collectAsStateWithLifecycle()
    val heard by remember(state, sourceId) {
        derivedStateOf(structuralEqualityPolicy()) {
            state.value.takeIf { it.isReading(sourceId) }?.let(pick)
        }
    }
    return heard
}

/** A tap on the words of the message being read, read on from with a tap's haptic. */
@Composable
private fun rememberJump(viewModel: SpeechViewModel): (Int, Int) -> Unit {
    val haptics = LocalHapticFeedback.current
    return remember(viewModel, haptics) {
        { block: Int, offset: Int ->
            haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
            viewModel.jump(block, offset)
        }
    }
}

private val SpeechState.readingMode: ReadingMode
    get() = when {
        isLoading -> ReadingMode.Preparing
        mode == SpeechState.Mode.Paused -> ReadingMode.Paused
        else -> ReadingMode.Speaking
    }

/** What the voice marks in a message being read; none yet while the Mac renders. */
private data class Heard(val mode: ReadingMode, val mark: SpokenMark?, val follow: Int?)

private data class HeardBlock(val block: Int?, val follow: Int?)

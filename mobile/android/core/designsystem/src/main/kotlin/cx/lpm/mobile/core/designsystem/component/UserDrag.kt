package cx.lpm.mobile.core.designsystem.component

import androidx.compose.foundation.interaction.DragInteraction
import androidx.compose.foundation.interaction.InteractionSource
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import kotlinx.coroutines.flow.filterIsInstance

/**
 * Hears each drag the reader starts on what [source] scrolls: them scrolling, not the
 * app scrolling for them (iOS `SpeechDragWatcher`).
 */
@Composable
fun OnUserDrag(source: InteractionSource, onDrag: () -> Unit) {
    val drag by rememberUpdatedState(onDrag)
    LaunchedEffect(source) {
        source.interactions.filterIsInstance<DragInteraction.Start>().collect { drag() }
    }
}

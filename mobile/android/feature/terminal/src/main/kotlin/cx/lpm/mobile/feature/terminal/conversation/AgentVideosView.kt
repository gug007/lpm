package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.model.AgentVideoPlace

private val LEAST_WIDTH = 260.dp
private val BESIDE = 10.dp

/**
 * The videos the chat's agent makes for one prompt, at the end of what came of it: one as
 * large as a video in a reply, several side by side where there's room.
 */
@Composable
internal fun AgentVideosView(
    place: AgentVideoPlace,
    actions: ConversationActions,
    modifier: Modifier = Modifier
) {
    if (place.ids.size == 1) {
        AgentVideoFigure(place.ids[0], place.since, several = false, actions, modifier)
        return
    }
    BoxWithConstraints(modifier.fillMaxWidth()) {
        val across = ((maxWidth + BESIDE) / (LEAST_WIDTH + BESIDE)).toInt().coerceAtLeast(1)
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            place.ids.chunked(across).forEach { ids ->
                Row(horizontalArrangement = Arrangement.spacedBy(BESIDE)) {
                    ids.forEach { id ->
                        AgentVideoFigure(
                            id,
                            place.since,
                            several = true,
                            actions,
                            Modifier.weight(1f)
                        )
                    }
                    repeat(across - ids.size) { Spacer(Modifier.weight(1f)) }
                }
            }
        }
    }
}

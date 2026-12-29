package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import cx.lpm.mobile.core.model.AgentVideo
import cx.lpm.mobile.core.model.AnswerVideo.Stage
import cx.lpm.mobile.core.model.ConversationRow

/**
 * A video of the agent's that got ready while the reader was further up, until they get to
 * the end or go to it: what the button back to the end says first.
 */
@Stable
internal class AgentVideoReady {
    private val making = mutableSetOf<String>()
    private var ready by mutableStateOf<String?>(null)

    fun read(videos: List<AgentVideo>, seesEnd: Boolean) {
        for (video in videos) {
            if (video.stage == Stage.Making) {
                making += video.id
            } else if (making.remove(video.id) && video.stage == Stage.Ready && !seesEnd) {
                ready = video.id
            }
        }
        if (videos.none { it.id == ready && it.stage == Stage.Ready }) ready = null
    }

    fun seen() {
        ready = null
    }

    /** The row it's in; null with none to say, or once a reply shows it. */
    fun row(rows: List<ConversationRow>): String? {
        val id = ready ?: return null
        return rows.firstOrNull { it is ConversationRow.Videos && id in it.place.ids }?.id
    }
}

@Composable
internal fun rememberAgentVideoReady(videos: List<AgentVideo>, seesEnd: Boolean): AgentVideoReady {
    val ready = remember { AgentVideoReady() }
    LaunchedEffect(videos) { ready.read(videos, seesEnd) }
    LaunchedEffect(seesEnd) { if (seesEnd) ready.seen() }
    return ready
}

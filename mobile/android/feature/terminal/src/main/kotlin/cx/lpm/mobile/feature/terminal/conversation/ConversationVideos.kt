package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import cx.lpm.mobile.core.model.AgentVideo
import cx.lpm.mobile.core.model.AnswerVideo
import cx.lpm.mobile.core.model.AnswerVideoDepth
import cx.lpm.mobile.core.model.VideoQuality

/**
 * What a chat's answers know of their videos (iOS `ConversationVideos`), and how to ask for
 * one. Read by the buttons and figures alone, so a video on its way doesn't draw the answers
 * again.
 */
@Stable
internal class ConversationVideos {
    /** By the answer's entry; null where none can be made. */
    var made by mutableStateOf<Map<String, AnswerVideo>?>(null)

    /** The videos the agent itself makes, by id. */
    var agent by mutableStateOf<Map<String, AgentVideo>>(emptyMap())

    /** Why none can be made, where the Mac says. */
    var off by mutableStateOf<String?>(null)

    /** Asks how far a video of an answer goes, by its entry. */
    var ask: (item: String) -> Unit = {}

    /** Says why none can be made. */
    var refuse: (why: String) -> Unit = {}
    var watch: (video: AnswerVideo) -> Unit = {}
    var start: (item: String, depth: AnswerVideoDepth, quality: VideoQuality?) -> Unit =
        { _, _, _ -> }

    /** Makes a finished one again at another quality, its script and voice kept. */
    var remake: (video: AnswerVideo, quality: VideoQuality) -> Unit = { _, _ -> }

    /** Takes away a video, or word of one that didn't finish, by its id. */
    var remove: (id: String) -> Unit = {}

    /** The button shows, dimmed where there's a reason none can be made. */
    val offered: Boolean get() = made != null || off != null
}

/** The chat's videos; null outside one that can have them. */
internal val LocalVideos = staticCompositionLocalOf<ConversationVideos?> { null }

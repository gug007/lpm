package cx.lpm.mobile.core.ui.media

import androidx.compose.runtime.Stable

/**
 * What the pictures and videos an answer names do, wherever they show: the chat's answers
 * and a reply's screen.
 */
@Stable
class ConversationMediaActions(
    /** A picture an answer names, or a video's still, by its path on the Mac, as fetched so far. */
    val picture: (path: String) -> ConversationMediaPicture? = { null },
    val onLoadPicture: (path: String) -> Unit = {},
    val onOpenPath: (String) -> Unit = {}
)

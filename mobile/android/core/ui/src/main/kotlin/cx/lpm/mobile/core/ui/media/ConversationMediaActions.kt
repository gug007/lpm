package cx.lpm.mobile.core.ui.media

import androidx.compose.runtime.Stable
import cx.lpm.mobile.core.model.MediaFile

/**
 * What the pictures and videos an answer names do, wherever they show: the chat's answers
 * and a reply's screen.
 */
@Stable
class ConversationMediaActions(
    /** A picture an answer names, or a video's still, as fetched so far. */
    val picture: (file: MediaFile) -> ConversationMediaPicture? = { null },
    val onLoadPicture: (file: MediaFile) -> Unit = {},
    val onOpenPath: (String) -> Unit = {}
)

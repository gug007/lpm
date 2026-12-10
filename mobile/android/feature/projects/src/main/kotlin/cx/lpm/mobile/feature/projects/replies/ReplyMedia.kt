package cx.lpm.mobile.feature.projects.replies

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.model.ConversationMedia
import cx.lpm.mobile.core.ui.media.ConversationMediaActions
import cx.lpm.mobile.core.ui.media.ConversationMediaMade
import cx.lpm.mobile.core.ui.media.ConversationMediaShots

/**
 * The pictures and videos a reply names, under its words as in its conversation (iOS
 * `ReplyMedia`): what lpm made large, the rest small. A tap opens the file.
 */
@Composable
internal fun ReplyMedia(
    media: ConversationMedia.Placed,
    actions: ConversationMediaActions,
    modifier: Modifier = Modifier
) {
    if (media.made.isEmpty() && media.named.isEmpty()) return
    Column(modifier.padding(top = 16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (media.made.isNotEmpty()) ConversationMediaMade(media.made, actions)
        if (media.named.isNotEmpty()) ConversationMediaShots(media.named, actions)
    }
}

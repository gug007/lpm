package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuDivider
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.model.AnswerVideo
import cx.lpm.mobile.feature.terminal.R

/** The ⋯ beside a finished video: making it again, as it is or better, and Remove. */
@Composable
internal fun AnswerVideoOptions(video: AnswerVideo, videos: ConversationVideos) {
    var open by remember { mutableStateOf(false) }
    Box {
        ConversationActionIcon(
            DesignR.drawable.ic_more_horiz,
            stringResource(R.string.conversation_video_options),
            onClick = { open = true }
        )
        ContextMenu(expanded = open, onDismissRequest = { open = false }) {
            AnswerVideoMakeItems(
                video,
                onAgain = { videos.start(video.item, video.depth, video.quality) },
                onRemake = { videos.remake(video, it) }
            )
            ContextMenuDivider()
            ContextMenuItem(
                title = stringResource(R.string.conversation_video_remove),
                onClick = { videos.remove(video.id) },
                icon = painterResource(DesignR.drawable.ic_delete),
                destructive = true
            )
        }
    }
}

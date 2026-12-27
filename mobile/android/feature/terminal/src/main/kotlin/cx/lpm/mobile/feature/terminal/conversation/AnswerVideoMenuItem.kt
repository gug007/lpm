package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.model.AnswerVideo
import cx.lpm.mobile.feature.terminal.R

/**
 * The Video button's place in a reply's More menu, while it's switched off in the row and
 * there's something to do.
 */
@Composable
internal fun AnswerVideoMenuItem(videos: ConversationVideos, item: String) {
    val stage = videos.made?.get(item)?.stage
    if (videos.off == null && (stage == null || stage == AnswerVideo.Stage.Failed)) {
        ContextMenuItem(
            title = stringResource(R.string.conversation_video),
            onClick = { videos.ask(item) },
            icon = painterResource(DesignR.drawable.ic_videocam)
        )
    }
}

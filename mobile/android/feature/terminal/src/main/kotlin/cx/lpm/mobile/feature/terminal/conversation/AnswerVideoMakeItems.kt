package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.model.AnswerVideo
import cx.lpm.mobile.core.model.VideoQuality
import cx.lpm.mobile.feature.terminal.R

/**
 * A video's menu rows that make it anew (iOS `AnswerVideoMakeButtons`): from the answer once
 * more, or as it is with a better picture.
 */
@Composable
internal fun AnswerVideoMakeItems(
    video: AnswerVideo,
    onAgain: () -> Unit,
    onRemake: (VideoQuality) -> Unit
) {
    ContextMenuItem(
        title = stringResource(R.string.conversation_video_again),
        onClick = onAgain,
        icon = painterResource(DesignR.drawable.ic_refresh)
    )
    if (video.stage != AnswerVideo.Stage.Ready) return
    video.quality?.better.orEmpty().forEach { quality ->
        ContextMenuItem(
            title = stringResource(R.string.conversation_video_better, quality.label),
            subtitle = stringResource(R.string.conversation_video_better_note),
            onClick = { onRemake(quality) },
            icon = painterResource(DesignR.drawable.ic_videocam)
        )
    }
}

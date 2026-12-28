package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AnswerVideo
import cx.lpm.mobile.core.model.AnswerVideo.Stage
import cx.lpm.mobile.core.model.VideoQuality
import cx.lpm.mobile.core.ui.media.ConversationMediaActions
import cx.lpm.mobile.core.ui.media.ConversationMediaVideo
import cx.lpm.mobile.feature.terminal.R

/**
 * The video of the answer in entry [item], under it: on its way, ready to play, or stopped,
 * each the size of the player, so what's being read doesn't move as one turns into the next.
 * The desktop's AnswerVideoFigure.
 */
@Composable
internal fun AnswerVideoFigure(
    item: String,
    media: ConversationMediaActions,
    modifier: Modifier = Modifier
) {
    val videos = LocalVideos.current ?: return
    val video = videos.made?.get(item) ?: return
    val failed = video.stage == Stage.Failed
    Column(modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Picture(video, videos, media)
        Row(
            Modifier.heightIn(min = 40.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = when (video.stage) {
                    Stage.Making -> stringResource(R.string.conversation_video_making)
                    Stage.Ready -> video.name
                    Stage.Failed -> video.failedLabel
                },
                style = LpmTheme.typography.caption1,
                color = with(LpmTheme.colors) { if (failed) red else secondaryLabel },
                maxLines = if (failed) 2 else 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f)
            )
            Actions(video, videos)
        }
        video.unfinished?.let { unfinished ->
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = stringResource(R.string.conversation_video_unfinished, unfinished.why),
                    style = LpmTheme.typography.caption1,
                    color = LpmTheme.colors.red,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                Dismiss { videos.remove(unfinished.id) }
            }
        }
    }
}

@Composable
private fun Dismiss(onClick: () -> Unit) = ConversationActionIcon(
    DesignR.drawable.ic_close,
    stringResource(R.string.conversation_dismiss),
    onClick = onClick
)

@Composable
private fun Picture(
    video: AnswerVideo,
    videos: ConversationVideos,
    media: ConversationMediaActions
) {
    when (video.stage) {
        Stage.Making -> VideoMakingFrame(video, video.startedAt, media)

        Stage.Ready -> video.media?.let { made ->
            val opens = remember(video, media) {
                ConversationMediaActions(media.picture, media.onLoadPicture) { videos.watch(video) }
            }
            ConversationMediaVideo(made, opens, title = video.name)
        }

        Stage.Failed -> VideoStillFrame(video.still, dim = 0.6f, media) {
            Icon(
                painterResource(DesignR.drawable.ic_warning),
                contentDescription = stringResource(R.string.conversation_video_failed),
                tint = Color.White,
                modifier = Modifier.size(26.dp)
            )
        }
    }
}

@Composable
private fun Actions(video: AnswerVideo, videos: ConversationVideos) {
    when (video.stage) {
        Stage.Making -> VideoPill(
            stringResource(R.string.conversation_video_stop),
            onClick = { videos.remove(video.id) }
        )

        Stage.Ready -> {
            val sharper = video.quality?.takeIf { it == VideoQuality.LOW }?.better?.firstOrNull()
            if (sharper != null) {
                VideoPill(
                    stringResource(R.string.conversation_video_sharper),
                    onClick = { videos.remake(video, sharper) },
                    hint = stringResource(R.string.conversation_video_better, sharper.label)
                )
            }
            AnswerVideoOptions(video, videos)
        }

        Stage.Failed -> {
            VideoPill(
                stringResource(R.string.conversation_try_again),
                onClick = { videos.start(video.item, video.depth, video.quality) }
            )
            Dismiss { videos.remove(video.id) }
        }
    }
}

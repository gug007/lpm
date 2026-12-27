package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.VideoInProgress
import cx.lpm.mobile.core.ui.media.ConversationMediaActions
import cx.lpm.mobile.core.ui.tickingNow

private const val CLOCK_TICK_MS = 15_000L

/**
 * A video on its way, asked for at [since], in the player it will be: how far its step is
 * where Play will be, what it's doing and how long is left, and its steps as the bar.
 */
@Composable
internal fun VideoMakingFrame(
    video: VideoInProgress,
    since: Long,
    media: ConversationMediaActions,
    modifier: Modifier = Modifier
) {
    VideoStillFrame(video.still, dim = 0.5f, media, modifier) {
        VideoMakingRing(video)
        Doing(video, since, Modifier.align(Alignment.BottomCenter))
    }
}

@Composable
private fun Doing(video: VideoInProgress, since: Long, modifier: Modifier = Modifier) {
    val style = LpmTheme.typography.caption1.copy(
        fontWeight = FontWeight.Medium,
        fontFeatureSettings = "tnum",
        color = Color.White
    )
    Column(
        modifier
            .fillMaxWidth()
            .background(
                Brush.verticalGradient(
                    0f to Color.Transparent,
                    0.5f to Color.Black.copy(alpha = 0.65f),
                    1f to Color.Black.copy(alpha = 0.9f)
                )
            )
            .padding(start = 14.dp, end = 14.dp, top = 40.dp, bottom = 13.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(
                text = video.doingLabel,
                style = style,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f)
            )
            Text(
                text = video.clock(since, tickingNow(periodMs = CLOCK_TICK_MS)),
                style = style,
                maxLines = 1
            )
        }
        AnswerVideoSteps(
            video,
            track = Color.White.copy(alpha = 0.26f),
            fill = videoTint
        )
    }
}

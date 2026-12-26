package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentVideo
import cx.lpm.mobile.core.model.AnswerVideo.Stage
import cx.lpm.mobile.core.ui.media.ConversationMediaActions
import cx.lpm.mobile.core.ui.media.ConversationMediaPictureView
import cx.lpm.mobile.core.ui.tickingNow
import cx.lpm.mobile.feature.terminal.R

private const val CLOCK_TICK_MS = 15_000L

/**
 * A video with nothing to play yet, in the player it will be: its newest picture under how
 * far it is, or under why it came to nothing.
 */
@Composable
internal fun AgentVideoFrame(
    video: AgentVideo,
    since: Long,
    media: ConversationMediaActions,
    modifier: Modifier = Modifier
) {
    val failed = video.stage == Stage.Failed
    Box(
        modifier
            .fillMaxWidth()
            .aspectRatio(16f / 9f)
            .clip(RoundedCornerShape(14.dp))
            .background(Color(0xFF161616))
            .semantics(mergeDescendants = true) {},
        contentAlignment = Alignment.Center
    ) {
        video.still?.let {
            ConversationMediaPictureView(it, media, Modifier.fillMaxSize(), small = true)
            Box(
                Modifier
                    .fillMaxSize()
                    .background(Color.Black.copy(alpha = if (failed) 0.75f else 0.5f))
            )
        }
        if (failed) {
            Failed(video)
        } else {
            AgentVideoRing(video)
            Making(video, since, Modifier.align(Alignment.BottomCenter))
        }
    }
}

@Composable
private fun Making(video: AgentVideo, since: Long, modifier: Modifier = Modifier) {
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
            fill = agentVideoTint
        )
    }
}

@Composable
private fun Failed(video: AgentVideo) {
    Column(
        Modifier.padding(horizontal = 20.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Icon(
            painterResource(DesignR.drawable.ic_warning),
            contentDescription = null,
            tint = Color(0xFFFCA5A5),
            modifier = Modifier.padding(bottom = 4.dp).size(24.dp)
        )
        Text(
            text = stringResource(R.string.conversation_video_failed),
            style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
            color = Color.White
        )
        Text(
            text = video.failedLabel,
            style = LpmTheme.typography.caption1.copy(textAlign = TextAlign.Center),
            color = Color.White.copy(alpha = 0.75f),
            maxLines = 2,
            overflow = TextOverflow.Ellipsis
        )
    }
}

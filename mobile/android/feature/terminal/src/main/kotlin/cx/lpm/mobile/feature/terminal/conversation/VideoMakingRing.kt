package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.model.VideoInProgress

/** Light in both themes, as it's drawn over a picture. */
internal val videoTint = Color(0xFFA78BFA)

/**
 * How far the step a video is on is, as a ring around the number. A step with nothing to
 * measure keeps the ring empty.
 */
@Composable
internal fun VideoMakingRing(video: VideoInProgress, modifier: Modifier = Modifier) {
    val share by animateFloatAsState(
        targetValue = if (video.now?.percent == null) 0f else video.stepShare,
        animationSpec = tween(500),
        label = "ring"
    )
    Box(
        modifier
            .size(54.dp)
            .background(Color.Black.copy(alpha = 0.6f), CircleShape)
            .drawBehind {
                val line = Stroke(3.5.dp.toPx(), cap = StrokeCap.Round)
                val inset = line.width / 2
                val at = Offset(inset, inset)
                val within = Size(size.width - line.width, size.height - line.width)
                drawArc(
                    Color.White.copy(alpha = 0.22f),
                    0f,
                    360f,
                    false,
                    at,
                    within,
                    style = line
                )
                if (share > 0f) {
                    drawArc(videoTint, -90f, 360f * share, false, at, within, style = line)
                }
            },
        contentAlignment = Alignment.Center
    ) {
        val percent = video.percentLabel
        if (percent != null) {
            // The ring keeps its size, so the number in it does too.
            val size = with(LocalDensity.current) { 13.dp.toSp() }
            Text(
                text = percent,
                style = TextStyle(
                    fontSize = size,
                    fontWeight = FontWeight.SemiBold,
                    fontFeatureSettings = "tnum",
                    color = Color.White
                ),
                maxLines = 1
            )
        } else {
            Icon(
                painterResource(DesignR.drawable.ic_videocam),
                contentDescription = null,
                tint = Color.White,
                modifier = Modifier.size(20.dp)
            )
        }
    }
}

package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AnswerVideo
import cx.lpm.mobile.core.model.VideoInProgress
import cx.lpm.mobile.core.ui.agentPausedTint

/** A bar for each step of a video on its way, the one it's on filled as far as it is. */
@Composable
internal fun AnswerVideoSteps(
    video: VideoInProgress,
    modifier: Modifier = Modifier,
    track: Color = LpmTheme.colors.label.copy(alpha = 0.16f),
    fill: Color = agentPausedTint
) {
    Row(modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        AnswerVideo.STEPS.indices.forEach { i ->
            val filled by animateFloatAsState(
                targetValue = if (i < video.step) {
                    1f
                } else if (i == video.step) {
                    video.stepShare
                } else {
                    0f
                },
                animationSpec = tween(500),
                label = "step"
            )
            Box(
                Modifier
                    .weight(1f)
                    .height(3.dp)
                    .clip(CircleShape)
                    .background(track)
            ) {
                Box(Modifier.fillMaxHeight().fillMaxWidth(filled).background(fill))
            }
        }
    }
}

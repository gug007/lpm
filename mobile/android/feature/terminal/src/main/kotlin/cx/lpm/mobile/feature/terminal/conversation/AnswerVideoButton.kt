package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.model.AnswerVideo
import cx.lpm.mobile.core.ui.agentPausedTint
import cx.lpm.mobile.feature.terminal.R

/**
 * A reply's Video button, for the answer in entry [item]: asks how far the video goes,
 * shows how far along it is, then opens it.
 */
@Composable
internal fun AnswerVideoButton(videos: ConversationVideos, item: String) {
    val video = videos.made?.get(item)
    val haptics = LocalHapticFeedback.current
    when (video?.stage) {
        AnswerVideo.Stage.Making -> Progress(video)

        AnswerVideo.Stage.Ready -> ConversationActionIcon(
            DesignR.drawable.ic_play_arrow_fill,
            stringResource(R.string.conversation_video_watch_label),
            onClick = { videos.watch(video) },
            tint = agentPausedTint
        )

        AnswerVideo.Stage.Failed, null -> {
            val off = videos.off
            ConversationActionIcon(
                DesignR.drawable.ic_videocam,
                stringResource(R.string.conversation_video),
                onClick = {
                    haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                    if (off == null) videos.ask(item) else videos.refuse(off)
                },
                modifier = Modifier.alpha(if (off == null) 1f else 0.4f)
            )
        }
    }
}

@Composable
private fun Progress(video: AnswerVideo) {
    val tint = agentPausedTint
    val label = stringResource(R.string.conversation_video_making_label)
    Box(
        Modifier
            .size(width = 34.dp, height = 30.dp)
            .clearAndSetSemantics {
                contentDescription = label
                stateDescription = video.doingLabel
            },
        contentAlignment = Alignment.Center
    ) {
        Canvas(Modifier.size(15.dp)) {
            val line = Stroke(2.dp.toPx(), cap = StrokeCap.Round)
            drawCircle(tint.copy(alpha = 0.28f), style = line)
            drawArc(tint, -90f, 360 * video.progress, useCenter = false, style = line)
        }
    }
}

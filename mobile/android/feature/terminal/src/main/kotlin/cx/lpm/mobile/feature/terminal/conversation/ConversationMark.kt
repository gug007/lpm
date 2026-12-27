package cx.lpm.mobile.feature.terminal.conversation

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.LocalStillMotion
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationTool
import cx.lpm.mobile.feature.terminal.R

/**
 * How a call went, told by its shape as well as its colour, as on the desktop: a spinner
 * while it runs, an amber dot while it waits on the reader's yes, then a check, a cross, a
 * turning arrow for a failure a later run of the same step put right, or a dash for one its
 * agent stopped before it came back. On a plain line only what's running, waiting or failed
 * has a colour.
 */
internal enum class MarkTone(@StringRes val word: Int, @DrawableRes val icon: Int?) {
    Running(R.string.conversation_mark_running, null),
    Waiting(R.string.conversation_mark_waiting, null),
    Done(R.string.conversation_mark_done, DesignR.drawable.ic_check),
    Failed(R.string.conversation_mark_failed, DesignR.drawable.ic_close),
    Retried(R.string.conversation_mark_retried, DesignR.drawable.ic_replay),
    Stopped(R.string.conversation_mark_stopped, DesignR.drawable.ic_remove);

    companion object {
        fun of(
            state: ConversationTool.State,
            running: Boolean,
            retried: Boolean = false
        ): MarkTone = when {
            running -> Running
            state == ConversationTool.State.Failed -> if (retried) Retried else Failed
            state == ConversationTool.State.Done -> Done
            else -> Stopped
        }
    }
}

@Composable
internal fun ConversationMark(tone: MarkTone, plain: Boolean = LocalStepLines.current) {
    val colors = LpmTheme.colors
    Box(Modifier.size(12.dp), contentAlignment = Alignment.Center) {
        val icon = tone.icon
        if (tone == MarkTone.Waiting) {
            ConversationAskDot(Modifier.requiredSize(13.dp))
        } else if (icon == null) {
            ConversationSpinner(colors.blue)
        } else {
            Icon(
                painter = painterResource(icon),
                contentDescription = null,
                tint = when (tone) {
                    MarkTone.Done -> if (plain) colors.secondaryLabel else colors.green
                    MarkTone.Failed -> colors.red
                    else -> colors.secondaryLabel
                },
                modifier = Modifier.requiredSize(16.dp)
            )
        }
    }
}

/** The desktop's turning arc; it holds still when animations are off or in Battery Saver. */
@Composable
private fun ConversationSpinner(color: Color) {
    val turn = if (LocalStillMotion.current) {
        null
    } else {
        rememberInfiniteTransition(label = "spinner").animateFloat(
            initialValue = 0f,
            targetValue = 360f,
            animationSpec = infiniteRepeatable(
                tween(SPIN_MS, easing = LinearEasing),
                RepeatMode.Restart
            ),
            label = "turn"
        )
    }
    Canvas(
        Modifier
            .size(12.dp)
            .padding(1.dp)
            .graphicsLayer { rotationZ = turn?.value ?: 0f }
    ) {
        drawArc(
            color = color,
            startAngle = 0f,
            sweepAngle = ARC_DEGREES,
            useCenter = false,
            style = Stroke(width = 1.75.dp.toPx(), cap = StrokeCap.Round)
        )
    }
}

private const val SPIN_MS = 1_000
private const val ARC_DEGREES = 270f

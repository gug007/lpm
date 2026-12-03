package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.keyframes
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.model.WorkingActivity
import cx.lpm.mobile.core.ui.AgentMark
import cx.lpm.mobile.core.ui.AgentMarkIcon
import cx.lpm.mobile.core.ui.ElapsedText

/**
 * The agent at work under its newest entry: what it's at and for how long, as the
 * desktop shows it (iOS `ConversationWorkingLine`).
 */
@Composable
internal fun ConversationWorkingLine(
    agent: ProjectAgentRow,
    activity: WorkingActivity?,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val style = LpmTheme.typography.subheadline
    val since = agent.since
    Row(
        modifier.semantics(mergeDescendants = true) {},
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        ConversationWorkingMark(agent.provider, breathing = true)
        Text(
            text = activity?.verb ?: AgentState.Working.label,
            modifier = Modifier.sheen(sheenProgress(), colors.secondaryLabel, colors.label),
            color = colors.secondaryLabel,
            style = style.copy(fontWeight = FontWeight.SemiBold),
            maxLines = 1
        )
        val subject = activity?.subject.orEmpty()
        if (subject.isNotEmpty()) {
            Text(
                text = subject,
                modifier = Modifier.weight(1f, fill = false),
                color = colors.secondaryLabel,
                style = if (activity?.code ==
                    true
                ) {
                    style.copy(fontFamily = FontFamily.Monospace)
                } else {
                    style
                },
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        if (since != null) {
            Row {
                Text(
                    text = "· ",
                    modifier = Modifier.clearAndSetSemantics {},
                    color = colors.secondaryLabel,
                    style = style
                )
                ElapsedText(
                    since = since,
                    until = agent.until,
                    color = colors.secondaryLabel,
                    style = style
                )
            }
        }
    }
}

private val EaseInOut = CubicBezierEasing(0.42f, 0f, 0.58f, 1f)

/** How far the sheen's light has crossed: over in two thirds of its lap, then a rest. */
@Composable
private fun sheenProgress(): () -> Float {
    val transition = rememberInfiniteTransition(label = "sheen")
    val progress = transition.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(
            keyframes {
                durationMillis = SHEEN_MS
                0f at 0 using EaseInOut
                1f at SHEEN_ACROSS_MS
                1f at SHEEN_MS
            },
            RepeatMode.Restart
        ),
        label = "progress"
    )
    return { progress.value }
}

/** The desktop's sheen on the Working line: a band of [light] across [base] text. */
private fun Modifier.sheen(progress: () -> Float, base: Color, light: Color): Modifier =
    graphicsLayer(compositingStrategy = CompositingStrategy.Offscreen)
        .drawWithContent {
            drawContent()
            val start = -size.width * 1.5f * (1 - progress())
            drawRect(
                brush = Brush.linearGradient(
                    0.42f to base,
                    0.5f to light,
                    0.58f to base,
                    start = Offset(start, 0f),
                    end = Offset(start + size.width * 2.5f, 0f)
                ),
                blendMode = BlendMode.SrcIn
            )
        }

/** The agent's mark beside "Working", breathing while it works (iOS `ConversationWorkingMark`). */
@Composable
internal fun ConversationWorkingMark(
    provider: String,
    breathing: Boolean,
    modifier: Modifier = Modifier
) {
    val mark = AgentMark.of(provider) ?: return
    val breath = if (breathing) {
        rememberInfiniteTransition(label = "working-mark").animateFloat(
            initialValue = 0f,
            targetValue = 1f,
            animationSpec = infiniteRepeatable(
                tween(BREATH_MS, easing = EaseInOut),
                RepeatMode.Reverse
            ),
            label = "breath"
        )
    } else {
        null
    }
    AgentMarkIcon(
        mark,
        modifier
            .size(15.dp)
            .graphicsLayer {
                val full = breath?.value ?: 1f
                val scale = 0.84f + 0.16f * full
                scaleX = scale
                scaleY = scale
                alpha = 0.5f + 0.5f * full
            }
    )
}

private const val SHEEN_MS = 2_600
private const val SHEEN_ACROSS_MS = 1_700
private const val BREATH_MS = 900

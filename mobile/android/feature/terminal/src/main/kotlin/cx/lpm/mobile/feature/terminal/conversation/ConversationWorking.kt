package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.model.WorkingActivity
import cx.lpm.mobile.core.model.tokensLabel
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
    modifier: Modifier = Modifier,
    tokens: Long? = null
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
            text = waveText(
                activity?.verb ?: AgentState.Working.label,
                colors.secondaryLabel,
                colors.label
            ),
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
        if (tokens != null) WorkingTokens(tokens, style)
    }
}

/**
 * What the turn has written so far: its own scope, so the wave redrawing the line each
 * frame leaves it be.
 */
@Composable
private fun WorkingTokens(tokens: Long, style: TextStyle) {
    val color = LpmTheme.colors.secondaryLabel
    Row {
        Text(
            text = "· ↓ ",
            modifier = Modifier.clearAndSetSemantics {},
            color = color,
            style = style
        )
        Text(
            text = tokensLabel(tokens),
            color = color,
            style = style.copy(fontFeatureSettings = "tnum"),
            maxLines = 1
        )
    }
}

private val EaseInOut = CubicBezierEasing(0.42f, 0f, 0.58f, 1f)

/**
 * The desktop's wave on the Working line (iOS `ConversationWave`): each letter of
 * [verb] brightens from [base] to [light] in turn, one wave per breath of the mark.
 */
@Composable
private fun waveText(verb: String, base: Color, light: Color): AnnotatedString {
    val time by rememberInfiniteTransition(label = "wave").animateFloat(
        initialValue = 0f,
        targetValue = WAVE_CYCLE_MS.toFloat(),
        animationSpec = infiniteRepeatable(
            tween(WAVE_CYCLE_MS, easing = LinearEasing),
            RepeatMode.Restart
        ),
        label = "time"
    )
    return buildAnnotatedString {
        verb.forEachIndexed { index, letter ->
            withStyle(SpanStyle(color = lerp(base, light, waveLevel(time, index)))) {
                append(letter)
            }
        }
    }
}

/**
 * The first letter peaks as the mark reaches full size (0.9 s into its 1.8 s
 * breath); each next letter 60 ms later, rising over 14% of the cycle and falling
 * by 40%, as the desktop's `conversation-wave` keyframes do.
 */
private fun waveLevel(timeMs: Float, letter: Int): Float {
    val since = timeMs - WAVE_START_MS - letter * WAVE_STEP_MS
    val phase = since.mod(WAVE_CYCLE_MS.toFloat()) / WAVE_CYCLE_MS
    return when {
        phase < WAVE_PEAK -> EaseInOut.transform(phase / WAVE_PEAK)
        phase < WAVE_END -> 1 - EaseInOut.transform((phase - WAVE_PEAK) / (WAVE_END - WAVE_PEAK))
        else -> 0f
    }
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
            .size(13.dp)
            .graphicsLayer {
                val full = breath?.value ?: 1f
                val scale = 0.84f + 0.16f * full
                scaleX = scale
                scaleY = scale
                alpha = 0.5f + 0.5f * full
            }
    )
}

private const val BREATH_MS = 900
private const val WAVE_CYCLE_MS = 1_800
private const val WAVE_START_MS = 650
private const val WAVE_STEP_MS = 60
private const val WAVE_PEAK = 0.14f
private const val WAVE_END = 0.4f

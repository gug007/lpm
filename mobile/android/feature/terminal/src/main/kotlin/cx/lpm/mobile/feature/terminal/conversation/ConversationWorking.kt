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
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.LocalStillMotion
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.model.WorkingActivity
import cx.lpm.mobile.core.model.tokensLabel
import cx.lpm.mobile.core.ui.AgentMark
import cx.lpm.mobile.core.ui.AgentMarkIcon
import cx.lpm.mobile.core.ui.ElapsedText
import cx.lpm.mobile.feature.terminal.R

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
        WaveVerb(
            verb = activity?.verb ?: AgentState.Working.label,
            base = colors.secondaryLabel,
            light = colors.label,
            style = style.copy(fontWeight = FontWeight.SemiBold)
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
                // The command it names has a clock of its own, on its line.
                if (activity?.command == true) {
                    Text(
                        text = stringResource(R.string.conversation_working_turn),
                        color = colors.secondaryLabel,
                        style = style
                    )
                }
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

/** What the turn has written so far. */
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
 * The lit letters are drawn over the laid-out text 30 times a second, as on iOS, so
 * the wave moving neither recomposes the line nor measures it again.
 */
@Composable
private fun WaveVerb(verb: String, base: Color, light: Color, style: TextStyle) {
    var layout by remember { mutableStateOf<TextLayoutResult?>(null) }
    val time = if (LocalStillMotion.current) {
        null
    } else {
        rememberInfiniteTransition(label = "wave").animateFloat(
            initialValue = 0f,
            targetValue = WAVE_CYCLE_MS.toFloat(),
            animationSpec = infiniteRepeatable(
                tween(WAVE_CYCLE_MS, easing = LinearEasing),
                RepeatMode.Restart
            ),
            label = "time"
        )
    }
    val frame = remember(time) {
        time?.let { clock -> derivedStateOf { (clock.value / WAVE_FRAME_MS).toInt() } }
    }
    Text(
        text = verb,
        modifier = if (frame == null) {
            Modifier
        } else {
            Modifier.drawWithContent {
                drawContent()
                val text = layout ?: return@drawWithContent
                val now = frame.value * WAVE_FRAME_MS
                for (index in verb.indices) {
                    val level = waveLevel(now, index)
                    if (level <= 0f) continue
                    val box = text.getBoundingBox(index)
                    clipRect(left = box.left, top = 0f, right = box.right, bottom = size.height) {
                        drawText(text, color = light, alpha = level)
                    }
                }
            }
        },
        color = base,
        style = style,
        maxLines = 1,
        onTextLayout = { layout = it }
    )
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
    val breath = if (breathing && !LocalStillMotion.current) {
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
private const val WAVE_FRAME_MS = 1_000f / 30
private const val WAVE_START_MS = 650
private const val WAVE_STEP_MS = 60
private const val WAVE_PEAK = 0.14f
private const val WAVE_END = 0.4f

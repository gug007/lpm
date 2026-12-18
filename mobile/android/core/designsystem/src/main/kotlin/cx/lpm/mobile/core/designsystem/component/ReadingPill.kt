package cx.lpm.mobile.core.designsystem.component

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.StartOffset
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.onLongClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/**
 * What a message's read-aloud button becomes while that message is read: the voice's
 * bars and how it's going ("Preparing", "Reading", "Paused"). A tap stops the reading,
 * so it's named "Stop reading" as the stop button it replaced was; [onLongClick] is a
 * long press (the engine and speed menu).
 */
@Composable
fun ReadingPill(
    mode: ReadingMode,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    onLongClick: (() -> Unit)? = null
) {
    val tint = LpmTheme.colors.tint
    val stop = stringResource(R.string.reading_stop)
    Row(
        modifier
            .height(26.dp)
            .background(tint.copy(alpha = 0.12f), CircleShape)
            .clickableNoIndication(onClick = onClick, onLongClick = onLongClick)
            .clearAndSetSemantics {
                contentDescription = stop
                role = Role.Button
                onClick {
                    onClick()
                    true
                }
                if (onLongClick != null) {
                    onLongClick {
                        onLongClick()
                        true
                    }
                }
            }
            .padding(horizontal = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (mode == ReadingMode.Preparing) {
            ActivityIndicator(size = ActivityIndicatorSize.Mini, color = tint)
        } else {
            VoiceBars(moving = mode == ReadingMode.Speaking, color = tint)
        }
        Text(
            text = stringResource(
                when (mode) {
                    ReadingMode.Preparing -> R.string.reading_preparing
                    ReadingMode.Speaking -> R.string.reading_speaking
                    ReadingMode.Paused -> R.string.reading_paused
                }
            ),
            style = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.SemiBold),
            color = tint,
            maxLines = 1
        )
    }
}

/** Three bars that bounce while the voice speaks and hold still, uneven, while it's paused. */
@Composable
private fun VoiceBars(moving: Boolean, color: Color) {
    val transition = if (moving) rememberInfiniteTransition(label = "voice") else null
    Row(
        Modifier.height(BarHeight),
        horizontalArrangement = Arrangement.spacedBy(2.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        RESTING.forEachIndexed { i, rest ->
            val bounce = transition?.animateFloat(
                initialValue = 0.35f,
                targetValue = 1f,
                animationSpec = infiniteRepeatable(
                    tween(BOUNCE_MS, easing = LinearEasing),
                    RepeatMode.Reverse,
                    StartOffset(i * STAGGER_MS)
                ),
                label = "bar$i"
            )
            Box(
                Modifier
                    .size(width = 2.5.dp, height = BarHeight)
                    .graphicsLayer { scaleY = bounce?.value ?: rest }
                    .background(color, RoundedCornerShape(1.25.dp))
            )
        }
    }
}

private val BarHeight = 12.dp
private val RESTING = listOf(0.55f, 1f, 0.7f)
private const val BOUNCE_MS = 420
private const val STAGGER_MS = 140

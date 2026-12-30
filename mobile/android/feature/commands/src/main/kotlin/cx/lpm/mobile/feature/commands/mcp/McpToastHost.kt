package cx.lpm.mobile.feature.commands.mcp

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.commands.McpToast
import cx.lpm.mobile.core.data.commands.McpToastAction
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import kotlinx.coroutines.delay

/** The store's toast at the foot of [content], gone after a few seconds (iOS `mcpToast`). */
@Composable
internal fun McpToastHost(
    toast: McpToast?,
    onDismiss: (Long) -> Unit,
    modifier: Modifier = Modifier,
    content: @Composable BoxScope.() -> Unit
) {
    val dismiss by rememberUpdatedState(onDismiss)
    LaunchedEffect(toast?.id) {
        val shown = toast ?: return@LaunchedEffect
        delay(if (shown.actions.isEmpty()) VISIBLE_MS else ACTION_VISIBLE_MS)
        dismiss(shown.id)
    }
    Box(modifier) {
        content()
        AnimatedContent(
            targetState = toast,
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth(),
            contentAlignment = Alignment.BottomCenter,
            transitionSpec = { fadeIn(tween(FADE_MS)) togetherWith fadeOut(tween(FADE_MS)) },
            label = "mcp-toast"
        ) { shown ->
            if (shown != null) McpToastView(shown, onDone = { dismiss(shown.id) })
        }
    }
}

/** What an MCP server change says, and the buttons for what it left to do (iOS `McpToastView`). */
@Composable
private fun McpToastView(toast: McpToast, onDone: () -> Unit) {
    val colors = LpmTheme.colors
    val detail = toast.detail
    Row(
        modifier = Modifier
            .padding(start = 16.dp, end = 16.dp, bottom = 12.dp)
            .background(Color.Black.copy(alpha = GROUND_ALPHA), Corner)
            .border(1.dp, Color.White.copy(alpha = BORDER_ALPHA), Corner)
            .semantics { liveRegion = LiveRegionMode.Polite }
            .padding(horizontal = 14.dp, vertical = if (detail == null) 9.dp else 12.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Icon(
            painterResource(if (toast.failed) WarningIcon else DoneIcon),
            contentDescription = null,
            tint = if (toast.failed) colors.orange else colors.green,
            modifier = Modifier
                .padding(top = 1.dp)
                .size(16.dp)
        )
        Column(
            Modifier.weight(1f, fill = false),
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            val style = LpmTheme.typography.footnote
            Text(
                text = toast.text,
                style = if (detail == null) style else style.copy(fontWeight = FontWeight.SemiBold),
                color = Color.White,
                maxLines = MAX_LINES
            )
            if (detail != null) {
                Text(
                    text = detail,
                    style = LpmTheme.typography.caption1,
                    color = Color.White.copy(alpha = DETAIL_ALPHA)
                )
            }
            if (toast.actions.isNotEmpty()) {
                FlowRow(
                    modifier = Modifier.padding(top = 8.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    toast.actions.forEachIndexed { i, action ->
                        ToastButton(action, first = i == 0, onDone)
                    }
                }
            }
        }
    }
}

@Composable
private fun ToastButton(action: McpToastAction, first: Boolean, onDone: () -> Unit) {
    Text(
        text = action.label,
        style = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.SemiBold),
        color = if (first) Color.Black else Color.White,
        modifier = Modifier
            .background(Color.White.copy(alpha = if (first) 1f else REST_ALPHA), CircleShape)
            .clickableNoIndication(onClick = {
                onDone()
                action.run()
            })
            .padding(horizontal = 12.dp, vertical = 5.dp)
    )
}

private val Corner = RoundedCornerShape(18.dp)
private val WarningIcon = DesignR.drawable.ic_warning_fill
private val DoneIcon = DesignR.drawable.ic_check_circle_fill
private const val VISIBLE_MS = 6_000L

/** One with a button stays long enough to reach it, as the desktop's does. */
private const val ACTION_VISIBLE_MS = 10_000L
private const val FADE_MS = 200
private const val MAX_LINES = 8
private const val GROUND_ALPHA = 0.85f
private const val BORDER_ALPHA = 0.15f
private const val DETAIL_ALPHA = 0.75f

/** A button after the first. */
private const val REST_ALPHA = 0.2f

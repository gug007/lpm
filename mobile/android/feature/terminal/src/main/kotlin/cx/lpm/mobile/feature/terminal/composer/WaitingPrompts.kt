package cx.lpm.mobile.feature.terminal.composer

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationAgentsTray
import cx.lpm.mobile.core.ui.LocalMachineNoun
import cx.lpm.mobile.feature.terminal.R

/**
 * The prompts waiting for the Mac, above the composer: each as the bubble it will
 * be, under it the line a waiting Start or Stop shows on its project. Kept in step
 * with iOS's `WaitingPromptsView`.
 */
@Composable
internal fun WaitingPrompts(
    waiting: List<WaitingPrompt>,
    onEdit: (String) -> Unit,
    onRetry: (String) -> Unit
) {
    if (waiting.isEmpty()) return
    Column(
        Modifier
            .fillMaxWidth()
            .padding(start = 12.dp, end = 12.dp, top = 8.dp),
        horizontalAlignment = Alignment.End,
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        waiting.forEach { prompt ->
            WaitingPromptRow(prompt, onEdit = {
                onEdit(prompt.id)
            }, onRetry = { onRetry(prompt.id) })
        }
    }
}

@Composable
private fun WaitingPromptRow(prompt: WaitingPrompt, onEdit: () -> Unit, onRetry: () -> Unit) {
    val tint = if (prompt.expired) LpmTheme.colors.red else LpmTheme.colors.orange
    val text = ConversationAgentsTray.typed(prompt.text)
    val described = stringResource(R.string.waiting_prompt_described, text)
    Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(
            text,
            style = LpmTheme.typography.body,
            color = LpmTheme.colors.label.copy(alpha = 0.6f),
            maxLines = 3,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier
                .widthIn(max = 320.dp)
                .semantics { contentDescription = described }
                .background(LpmTheme.colors.label.copy(alpha = 0.06f), BubbleShape)
                .dashedBorder(tint.copy(alpha = 0.55f))
                .padding(horizontal = 14.dp, vertical = 8.dp)
        )
        WaitingLine(prompt.expired, prompt.kept, tint, onEdit, onRetry)
    }
}

@Composable
private fun WaitingLine(
    expired: Boolean,
    kept: Boolean,
    tint: Color,
    onEdit: () -> Unit,
    onRetry: () -> Unit
) {
    val style = LpmTheme.typography.caption1
    val action = style.copy(fontWeight = FontWeight.SemiBold)
    Row(
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painterResource(
                if (expired) DesignR.drawable.ic_error else DesignR.drawable.ic_schedule
            ),
            contentDescription = null,
            tint = tint,
            modifier = Modifier.size(14.dp)
        )
        Text(
            when {
                expired -> stringResource(R.string.waiting_prompt_expired)
                kept -> stringResource(R.string.waiting_prompt_kept, LocalMachineNoun.current)
                else -> stringResource(R.string.waiting_prompt_waiting, LocalMachineNoun.current)
            },
            style = style,
            color = tint,
            maxLines = 1
        )
        Text(stringResource(R.string.waiting_prompt_dot), style = style, color = tint)
        if (expired) {
            LinkButton(
                stringResource(R.string.waiting_prompt_retry),
                onRetry,
                color = tint,
                textStyle = action
            )
            Text(stringResource(R.string.waiting_prompt_dot), style = style, color = tint)
        }
        LinkButton(
            stringResource(
                if (expired) R.string.waiting_prompt_edit else R.string.waiting_prompt_cancel
            ),
            onEdit,
            color = tint,
            textStyle = action
        )
    }
}

private val BubbleShape = RoundedCornerShape(18.dp)

private fun Modifier.dashedBorder(color: Color) = drawBehind {
    val radius = 18.dp.toPx()
    drawRoundRect(
        color = color,
        cornerRadius = CornerRadius(radius, radius),
        style = Stroke(
            width = 1.dp.toPx(),
            pathEffect = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 3.dp.toPx()))
        )
    )
}

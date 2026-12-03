package cx.lpm.mobile.feature.terminal.composer

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.PlainIconButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.QueuedPrompt
import cx.lpm.mobile.feature.terminal.R

/** What the queued prompts' rows do. */
internal class QueuedPromptActions(
    val onEdit: (QueuedPrompt) -> Unit = {},
    val onRemove: (QueuedPrompt) -> Unit = {},
    val onSendNow: (QueuedPrompt) -> Unit = {}
)

/**
 * The prompts waiting for the tab's agent to finish, above the composer, as the
 * desktop shows them. Kept in step with iOS's `QueuedPromptsView`.
 */
@Composable
internal fun QueuedPrompts(
    prompts: List<QueuedPrompt>,
    label: String,
    actions: QueuedPromptActions
) {
    if (prompts.isEmpty()) return
    Column(
        modifier = Modifier.fillMaxWidth().padding(start = 12.dp, end = 12.dp, top = 8.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Text(
            pluralStringResource(
                R.plurals.composer_queued_header,
                prompts.size,
                prompts.size,
                label
            ),
            style = LpmTheme.typography.caption1,
            color = LpmTheme.colors.secondaryLabel,
            modifier = Modifier.padding(horizontal = 4.dp)
        )
        for (prompt in prompts) QueuedPromptRow(prompt, actions)
    }
}

@Composable
private fun QueuedPromptRow(prompt: QueuedPrompt, actions: QueuedPromptActions) {
    val quiet = LpmTheme.colors.secondaryLabel
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(Color.White.copy(alpha = ROW_ALPHA), RoundedCornerShape(10.dp))
            .padding(horizontal = 10.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            prompt.text,
            style = LpmTheme.typography.subheadline,
            color = LpmTheme.colors.label,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f)
        )
        PlainIconButton(
            painterResource(DesignR.drawable.ic_edit),
            stringResource(R.string.composer_queued_edit),
            { actions.onEdit(prompt) },
            tint = quiet
        )
        PlainIconButton(
            painterResource(DesignR.drawable.ic_close),
            stringResource(R.string.composer_queued_remove),
            { actions.onRemove(prompt) },
            tint = quiet
        )
        LinkButton(
            stringResource(R.string.composer_queued_send_now),
            { actions.onSendNow(prompt) },
            icon = painterResource(DesignR.drawable.ic_arrow_upward),
            iconSize = 16.dp,
            textStyle = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold)
        )
    }
}

private const val ROW_ALPHA = 0.06f

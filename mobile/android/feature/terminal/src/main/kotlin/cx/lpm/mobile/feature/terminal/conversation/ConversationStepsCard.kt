package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.ConversationStepLine

/**
 * The card neighbouring steps share, a line each with a hairline between. The compact
 * chat draws them as plain lines, as the terminal does, each thought at the end of the
 * step it came with.
 */
@Composable
internal fun ConversationStepsCard(
    row: ConversationRow.Steps,
    live: Boolean,
    actions: ConversationActions,
    modifier: Modifier = Modifier,
    preview: String? = null
) {
    if (compactChat()) {
        val lines = remember(row.steps) { ConversationStepLine.of(row.steps) }
        CompositionLocalProvider(LocalStepLines provides true) {
            Column(modifier.fillMaxWidth()) {
                lines.forEach { line ->
                    key(line.step.id) {
                        ConversationThoughtLine(line, live, actions, preview = preview)
                    }
                }
            }
        }
    } else {
        Column(
            modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(10.dp))
                .background(LpmTheme.colors.label.copy(alpha = 0.05f))
        ) {
            row.steps.forEachIndexed { index, step ->
                if (index > 0) ConversationHairline()
                key(step.id) { ConversationStepEntry(step, live, actions, preview = preview) }
            }
        }
    }
}

/** The rule between a card's lines. */
@Composable
internal fun ConversationHairline(modifier: Modifier = Modifier) {
    Box(
        modifier
            .fillMaxWidth()
            .height(1.dp)
            .background(LpmTheme.colors.label.copy(alpha = 0.09f))
    )
}

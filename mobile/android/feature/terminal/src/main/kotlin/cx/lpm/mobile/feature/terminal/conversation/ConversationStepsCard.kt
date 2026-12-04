package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.ConversationStep

/** The card neighbouring steps share, a line each with a hairline between. */
@Composable
internal fun ConversationStepsCard(
    row: ConversationRow.Steps,
    live: Boolean,
    actions: ConversationActions,
    modifier: Modifier = Modifier,
    preview: String? = null
) {
    Column(
        modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .background(LpmTheme.colors.label.copy(alpha = 0.05f))
    ) {
        row.steps.forEachIndexed { index, step ->
            if (index > 0) ConversationHairline()
            key(step.id) {
                when (step) {
                    is ConversationStep.Call -> if (step.tool.isThought) {
                        ConversationThoughtRow(step.tool)
                    } else {
                        ConversationToolRow(
                            step.item,
                            step.tool,
                            live,
                            actions,
                            previews = step.item.id == preview
                        )
                    }

                    is ConversationStep.Lookups, is ConversationStep.Commands ->
                        ConversationCalls(step, live, actions)

                    is ConversationStep.Edits -> ConversationEdits(step.items, live, actions)
                }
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

package cx.lpm.mobile.core.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentDialogTab

private val TabShape = RoundedCornerShape(7.dp)

/**
 * A form's questions, a tab each, then Submit: the one on screen in the card's amber,
 * a ticked box on those answered. A tap moves the form there (the desktop's
 * ConversationAskTabs).
 */
@Composable
internal fun AgentAskTabs(
    tabs: List<AgentDialogTab>,
    enabled: Boolean,
    onPick: (Int) -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val questions = stringResource(R.string.ui_agent_ask_questions)
    val answered = stringResource(R.string.ui_agent_ask_answered)
    val unanswered = stringResource(R.string.ui_agent_ask_not_answered)
    FlowRow(
        modifier = modifier.semantics { contentDescription = questions },
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        tabs.forEachIndexed { index, tab ->
            val submit = index == tabs.lastIndex
            val icon = when {
                submit -> DesignR.drawable.ic_check
                tab.done -> DesignR.drawable.ic_check_box
                else -> DesignR.drawable.ic_check_box_outline_blank
            }
            val on = tab.current
            val tint = if (on) colors.orange else colors.secondaryLabel
            val fill = if (on) colors.orange.copy(alpha = 0.2f) else Color.Transparent
            Row(
                modifier = Modifier
                    .semantics {
                        if (!submit) stateDescription = if (tab.done) answered else unanswered
                    }
                    .background(fill, TabShape)
                    .selectable(
                        selected = tab.current,
                        interactionSource = remember { MutableInteractionSource() },
                        indication = null,
                        enabled = enabled,
                        role = Role.Tab,
                        onClick = { onPick(index) }
                    )
                    .heightIn(min = 30.dp)
                    .padding(horizontal = 10.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    painter = painterResource(icon),
                    contentDescription = null,
                    tint = tint,
                    modifier = Modifier.size(15.dp)
                )
                Text(
                    text = tab.label,
                    style = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.Medium),
                    color = tint,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
    }
}

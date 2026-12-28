package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.DisclosureChevron
import cx.lpm.mobile.core.designsystem.component.MarkdownText
import cx.lpm.mobile.core.designsystem.component.markdownPlainText
import cx.lpm.mobile.core.designsystem.component.rememberReaderToggle
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationProposal
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.feature.terminal.R

/**
 * A plan the reader has answered, on a line that opens to the whole of it. iOS
 * `ConversationProposalFold`, the desktop's ConversationProposalFold.
 */
@Composable
internal fun ConversationProposalFold(
    row: ConversationRow.Proposal,
    state: ConversationProposal.State,
    actions: ConversationActions,
    modifier: Modifier = Modifier
) {
    var expanded by rememberSaveable(row.id) { mutableStateOf(false) }
    Column(
        modifier
            .fillMaxWidth()
            .background(LpmTheme.colors.label.copy(alpha = 0.05f), RoundedCornerShape(12.dp))
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Line(
                plan = row.plan,
                state = state,
                expanded = expanded,
                onToggle = { expanded = !expanded },
                modifier = Modifier.weight(1f)
            )
            if (expanded) ConversationProposalActions(row.plan, state, actions)
        }
        if (expanded) MarkdownText(row.plan)
    }
}

/** What the plan is called, its steps and where it stands, as the button that opens it. */
@Composable
private fun Line(
    plan: String,
    state: ConversationProposal.State,
    expanded: Boolean,
    onToggle: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val style = LpmTheme.typography.footnote
    val gist = remember(plan) { ConversationProposal.gist(plan, ::markdownPlainText) }
    val name = stringResource(R.string.conversation_plan)
    val label = stringResource(proposalLabel(state))
    val steps = if (gist.steps > 0) {
        pluralStringResource(R.plurals.conversation_proposal_steps, gist.steps, gist.steps)
    } else {
        ""
    }
    val spoken = listOf(name, gist.title, steps, label).filter { it.isNotEmpty() }
        .joinToString(", ")
    val fold = stringResource(
        if (expanded) R.string.conversation_expanded else R.string.conversation_collapsed
    )
    val toggle = rememberReaderToggle()
    Row(
        modifier
            .then(toggle.place)
            .clickable(interactionSource = null, indication = null, role = Role.Button) {
                toggle(opens = !expanded)
                onToggle()
            }
            .clearAndSetSemantics {
                contentDescription = spoken
                stateDescription = fold
            },
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painterResource(DesignR.drawable.ic_description),
            contentDescription = null,
            modifier = Modifier.size(16.dp),
            tint = colors.secondaryLabel
        )
        Text(
            name,
            style = style.copy(fontWeight = FontWeight.SemiBold),
            color = colors.label,
            maxLines = 1
        )
        Row(Modifier.weight(1f)) {
            Text(
                gist.title,
                modifier = Modifier.weight(1f, fill = false),
                style = style,
                color = colors.secondaryLabel,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            if (steps.isNotEmpty()) {
                Text(
                    if (gist.title.isEmpty()) steps else " · $steps",
                    style = style,
                    color = colors.secondaryLabel,
                    maxLines = 1
                )
            }
        }
        Text(label, style = style, color = proposalTone(state), maxLines = 1)
        DisclosureChevron(Modifier.rotate(if (expanded) 90f else 0f))
    }
}

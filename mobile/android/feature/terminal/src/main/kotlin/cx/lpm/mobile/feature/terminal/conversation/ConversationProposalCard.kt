package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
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
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.MarkdownText
import cx.lpm.mobile.core.designsystem.component.PlainIconButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationProposal
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.feature.terminal.R

/**
 * A plan the agent put up for approval, as the document it is: where it stands, its
 * start, the rest on asking, and the whole of it full screen. iOS
 * `ConversationProposalCard`, the desktop's ConversationProposal.
 */
@Composable
internal fun ConversationProposalCard(
    row: ConversationRow.Proposal,
    live: Boolean,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val style = LpmTheme.typography.footnote
    val state = ConversationProposal.state(row.tool, live)
    val held = remember(row.plan) { ConversationProposal.held(row.plan) }
    var shown by rememberSaveable(row.id) { mutableStateOf(false) }
    var document by remember { mutableStateOf(false) }
    val copy = rememberCopy()
    val clipped = held && !shown
    Column(
        modifier
            .fillMaxWidth()
            .background(colors.label.copy(alpha = 0.05f), RoundedCornerShape(12.dp))
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Row(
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
                stringResource(R.string.conversation_proposal),
                style = style.copy(fontWeight = FontWeight.SemiBold),
                color = colors.label
            )
            Text(
                stringResource(proposalLabel(state)),
                modifier = Modifier.weight(1f),
                style = style,
                color = proposalTone(state),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            PlainIconButton(
                icon = painterResource(DesignR.drawable.ic_content_copy),
                contentDescription = stringResource(R.string.conversation_proposal_copy),
                onClick = { copy(row.plan) },
                tint = colors.secondaryLabel
            )
            PlainIconButton(
                icon = painterResource(DesignR.drawable.ic_open_in_full),
                contentDescription = stringResource(R.string.conversation_proposal_open),
                onClick = { document = true },
                tint = colors.secondaryLabel
            )
        }
        Box(
            if (clipped) {
                Modifier
                    .heightIn(max = 150.dp)
                    .clipToBounds()
                    .graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }
                    .drawWithContent {
                        drawContent()
                        drawRect(
                            Brush.verticalGradient(0.65f to Color.Black, 1f to Color.Transparent),
                            blendMode = BlendMode.DstIn
                        )
                    }
            } else {
                Modifier
            }
        ) {
            MarkdownText(row.plan)
        }
        if (held) {
            LinkButton(
                text = stringResource(
                    if (shown) R.string.conversation_show_less else R.string.conversation_show_all
                ),
                onClick = { shown = !shown },
                textStyle = style.copy(fontWeight = FontWeight.SemiBold)
            )
        }
    }
    if (document) ConversationProposalSheet(row.plan, state, onDismiss = { document = false })
}

internal fun proposalLabel(state: ConversationProposal.State): Int = when (state) {
    ConversationProposal.State.Waiting -> R.string.conversation_proposal_waiting
    ConversationProposal.State.Approved -> R.string.conversation_proposal_approved
    ConversationProposal.State.Declined -> R.string.conversation_proposal_declined
}

@Composable
private fun proposalTone(state: ConversationProposal.State): Color = when (state) {
    ConversationProposal.State.Waiting -> LpmTheme.colors.orange
    ConversationProposal.State.Approved -> LpmTheme.colors.green
    ConversationProposal.State.Declined -> LpmTheme.colors.secondaryLabel
}

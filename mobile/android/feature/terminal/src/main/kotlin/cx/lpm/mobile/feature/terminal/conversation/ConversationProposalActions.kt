package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.PlainIconButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationProposal
import cx.lpm.mobile.feature.terminal.R

/** Copies a proposed plan, or opens the whole of it full screen. */
@Composable
internal fun ConversationProposalActions(
    plan: String,
    state: ConversationProposal.State,
    actions: ConversationActions
) {
    var document by remember { mutableStateOf(false) }
    val copy = rememberCopy()
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        PlainIconButton(
            icon = painterResource(DesignR.drawable.ic_content_copy),
            contentDescription = stringResource(R.string.conversation_proposal_copy),
            onClick = { copy(plan) },
            tint = LpmTheme.colors.secondaryLabel
        )
        PlainIconButton(
            icon = painterResource(DesignR.drawable.ic_open_in_full),
            contentDescription = stringResource(R.string.conversation_proposal_open),
            onClick = { document = true },
            tint = LpmTheme.colors.secondaryLabel
        )
    }
    if (document) {
        ConversationProposalSheet(plan, state, actions, onDismiss = { document = false })
    }
}

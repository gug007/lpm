package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.MarkdownText
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationProposal
import cx.lpm.mobile.feature.terminal.R
import cx.lpm.mobile.feature.terminal.composer.SheetHeader

/**
 * A proposed plan whole, full screen, to read at length, and to answer under it while the
 * agent waits: iOS `ConversationProposalSheet`, the desktop's ConversationProposalDocument.
 */
@Composable
internal fun ConversationProposalSheet(
    plan: String,
    state: ConversationProposal.State,
    actions: ConversationActions,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier
) {
    val sheet = rememberModalSheetState()
    val copy = rememberCopy()
    var copied by remember { mutableStateOf(false) }
    ModalSheet(onDismissRequest = onDismiss, modifier = modifier, state = sheet) {
        SheetHeader(
            title = stringResource(R.string.conversation_proposal_title),
            leading = stringResource(
                if (copied) R.string.conversation_copied else R.string.conversation_copy
            ) to {
                copy(plan)
                copied = true
            },
            trailing = stringResource(R.string.conversation_done) to { sheet.dismiss(onDismiss) }
        )
        Column(
            Modifier
                .weight(1f)
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text(
                stringResource(proposalLabel(state)),
                style = LpmTheme.typography.footnote,
                color = LpmTheme.colors.secondaryLabel
            )
            MarkdownText(plan)
        }
        if (state == ConversationProposal.State.Waiting) {
            ConversationProposalAnswers(
                actions,
                onClose = { writing ->
                    sheet.dismiss {
                        onDismiss()
                        if (writing) actions.onFocusComposer()
                    }
                }
            )
        }
    }
}

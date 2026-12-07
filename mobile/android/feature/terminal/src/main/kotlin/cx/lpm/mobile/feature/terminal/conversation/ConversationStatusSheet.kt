package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ButtonRow
import cx.lpm.mobile.core.designsystem.component.EmptyState
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentStatusGroup
import cx.lpm.mobile.core.model.AgentStatusReply
import cx.lpm.mobile.core.model.AgentStatusRow
import cx.lpm.mobile.feature.terminal.R
import cx.lpm.mobile.feature.terminal.composer.SheetHeader

/**
 * /status sent from the chat: what Claude Code's own panel says, read off the tab's
 * terminal on the Mac and shown here (iOS `ConversationStatusSheet`).
 */
@Composable
internal fun ConversationStatusSheet(read: suspend () -> AgentStatusReply, onDismiss: () -> Unit) {
    val sheet = rememberModalSheetState()
    val copy = rememberCopy()
    var asks by remember { mutableIntStateOf(0) }
    var reply by remember { mutableStateOf<AgentStatusReply?>(null) }
    val reading by rememberUpdatedState(read)
    LaunchedEffect(asks) {
        reply = null
        reply = reading()
    }
    val groups = (reply as? AgentStatusReply.Read)?.groups
    ModalSheet(onDismissRequest = onDismiss, state = sheet) {
        SheetHeader(
            title = stringResource(R.string.conversation_status_title),
            leading = groups?.let {
                stringResource(R.string.conversation_copy) to { copy(AgentStatusGroup.text(it)) }
            },
            trailing = stringResource(R.string.conversation_done) to { sheet.dismiss(onDismiss) }
        )
        when (val shown = reply) {
            null -> Row(
                Modifier.fillMaxWidth().padding(top = 48.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
                verticalAlignment = Alignment.CenterVertically
            ) {
                ActivityIndicator()
                Text(
                    stringResource(R.string.conversation_status_asking),
                    color = LpmTheme.colors.secondaryLabel
                )
            }

            is AgentStatusReply.Failed -> Box(Modifier.fillMaxWidth().padding(top = 48.dp)) {
                EmptyState(
                    title = stringResource(R.string.conversation_status_failed),
                    icon = painterResource(DesignR.drawable.ic_warning),
                    description = shown.error
                )
            }

            is AgentStatusReply.Read -> SelectionContainer {
                Column(
                    Modifier
                        .fillMaxWidth()
                        .verticalScroll(rememberScrollState())
                        .padding(top = ListDefaults.ContentTopPadding)
                ) {
                    shown.groups.forEach { group ->
                        ListSection(header = group.title) { group.rows.forEach { StatusRow(it) } }
                    }
                }
            }
        }
        if (reply != null) {
            ListSection {
                ButtonRow(
                    text = stringResource(R.string.conversation_status_refresh),
                    onClick = { asks++ }
                )
            }
        }
    }
}

@Composable
private fun StatusRow(row: AgentStatusRow) {
    ListRow {
        if (row.label.isEmpty()) {
            Text(row.value, style = LpmTheme.typography.body, modifier = Modifier.weight(1f))
        } else {
            Text(row.label, style = LpmTheme.typography.body)
            Text(
                row.value,
                style = LpmTheme.typography.body,
                color = LpmTheme.colors.secondaryLabel,
                textAlign = TextAlign.End,
                modifier = Modifier.weight(1f).padding(start = 16.dp)
            )
        }
    }
}

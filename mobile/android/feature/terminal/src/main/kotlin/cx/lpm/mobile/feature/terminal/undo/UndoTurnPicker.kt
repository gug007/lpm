package cx.lpm.mobile.feature.terminal.undo

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.conversation.UndoableTurns
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.TurnCheckpoint
import cx.lpm.mobile.core.model.relativeAgo
import cx.lpm.mobile.feature.terminal.R
import cx.lpm.mobile.feature.terminal.composer.SheetHeader

/**
 * "Undo last turn…" from a tab's menu, for an agent whose turns aren't shown as a chat:
 * its recent turns lpm can undo, newest first, read by [load]. Picking one asks as the
 * chat does. The desktop's UndoTurnPicker (iOS `UndoTurnPicker`).
 */
@Composable
internal fun UndoTurnPicker(
    load: suspend () -> UndoableTurns,
    onPick: (TurnCheckpoint) -> Unit,
    onDismiss: () -> Unit
) {
    val sheet = rememberModalSheetState(medium = true)
    var read by remember { mutableStateOf<UndoableTurns?>(null) }
    val loader by rememberUpdatedState(load)
    LaunchedEffect(Unit) { read = loader() }
    val turns = read?.turns.orEmpty()
    val said = read?.error ?: stringResource(
        if (read?.turns?.isEmpty() ==
            true
        ) {
            R.string.undo_turn_none
        } else {
            R.string.undo_turn_pick_text
        }
    )
    ModalSheet(onDismissRequest = onDismiss, state = sheet, fullHeight = false) {
        SheetHeader(
            title = stringResource(R.string.undo_turn_pick_title),
            leading = stringResource(R.string.conversation_cancel) to { sheet.dismiss(onDismiss) }
        )
        Column(
            Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(top = ListDefaults.ContentTopPadding)
        ) {
            val header = @Composable {
                Text(
                    said,
                    style = LpmTheme.typography.subheadline,
                    color = LpmTheme.colors.secondaryLabel
                )
            }
            if (turns.isEmpty()) {
                Box(Modifier.padding(horizontal = ListDefaults.Margin + ListDefaults.RowPadding)) {
                    header()
                }
            } else {
                ListSection(headerContent = header) {
                    turns.forEach { turn ->
                        TurnRow(turn) { sheet.dismiss { onPick(turn) } }
                    }
                }
            }
            if (read == null) {
                Box(
                    Modifier.fillMaxWidth().padding(top = 32.dp),
                    contentAlignment = Alignment.Center
                ) {
                    ActivityIndicator()
                }
            }
        }
    }
}

@Composable
private fun TurnRow(turn: TurnCheckpoint, onClick: () -> Unit) {
    val ago = relativeAgo(turn.at / 1_000, System.currentTimeMillis() / 1_000)
    ListRow(
        onClick = onClick,
        trailing = {
            Text(
                turnLabel(turn),
                style = LpmTheme.typography.footnote,
                color = LpmTheme.colors.secondaryLabel
            )
        }
    ) {
        Text(
            stringResource(R.string.undo_turn_started, ago),
            style = LpmTheme.typography.body,
            color = LpmTheme.colors.label,
            modifier = Modifier.weight(1f)
        )
    }
}

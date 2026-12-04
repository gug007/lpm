package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.GlassCapsuleButton
import cx.lpm.mobile.core.designsystem.component.GlassIconButton
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.PromptChip
import cx.lpm.mobile.feature.terminal.R

/** What a chip in a sent prompt stood for, to read rather than change. */
@Composable
internal fun ConversationPromptChipCard(chip: PromptChip, onDismiss: () -> Unit) {
    val sheet = rememberModalSheetState(medium = true)
    val copy = rememberCopy()
    val type = LpmTheme.typography
    ModalSheet(onDismissRequest = onDismiss, state = sheet, plain = true) {
        Box(
            Modifier
                .fillMaxWidth()
                .padding(start = 16.dp, end = 16.dp, top = 16.dp)
                .height(44.dp)
        ) {
            GlassCapsuleButton(
                text = stringResource(R.string.conversation_done),
                onClick = { sheet.dismiss(onDismiss) },
                modifier = Modifier.align(Alignment.CenterStart)
            )
            Text(
                text = chip.detail?.let { "${chip.label} · $it" } ?: chip.label,
                style = type.headline,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier
                    .align(Alignment.Center)
                    .padding(horizontal = 96.dp)
            )
            GlassIconButton(
                icon = painterResource(DesignR.drawable.ic_content_copy),
                contentDescription = stringResource(R.string.conversation_copy),
                onClick = { copy(chip.sent) },
                modifier = Modifier.align(Alignment.CenterEnd)
            )
        }
        SelectionContainer(
            Modifier
                .weight(1f)
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
        ) {
            Text(
                text = chip.sent,
                style = type.footnote.copy(fontFamily = FontFamily.Monospace),
                color = LpmTheme.colors.label,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(16.dp)
            )
        }
    }
}

package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.selection.DisableSelection
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.LocalCodeWrap
import cx.lpm.mobile.core.designsystem.component.rememberReaderToggle
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationDiffEntry
import cx.lpm.mobile.core.model.ConversationDiffFold
import cx.lpm.mobile.core.model.ConversationDiffRow
import cx.lpm.mobile.feature.terminal.R
import java.text.NumberFormat

/**
 * A diff as lines with their numbers: unchanged lines away from any change folded until
 * asked for, and the words that changed within a line marked. The lines keep to one line
 * each and scroll sideways together, unless the reader picked Wrap ([LocalCodeWrap]; the
 * desktop's ConversationDiff).
 */
@Composable
internal fun ConversationFoldedDiff(text: String, modifier: Modifier = Modifier) {
    val rows = remember(text) { ConversationDiffRow.parse(text) }
    val entries = remember(rows) { ConversationDiffFold.fold(rows) }
    val words = remember(rows) { ConversationDiffFold.wordChanges(rows) }
    val opened = remember(text) { mutableStateListOf<Int>() }
    val wrap = LocalCodeWrap.current?.on == true
    BoxWithConstraints(modifier.fillMaxWidth()) {
        val visible = maxWidth
        SelectionContainer {
            Column(
                if (wrap) {
                    Modifier.padding(vertical = 4.dp)
                } else {
                    Modifier
                        .horizontalScroll(rememberScrollState())
                        .padding(vertical = 4.dp)
                        // At least the visible width, so a row's tint reaches the edge when
                        // every line is shorter than it.
                        .widthIn(min = visible)
                        .width(IntrinsicSize.Max)
                }
            ) {
                entries.forEach { entry ->
                    key(entry.id) {
                        when (entry) {
                            is ConversationDiffEntry.Row ->
                                ConversationDiffLine(
                                    entry.line.row,
                                    span = words[entry.line.index],
                                    wrap = wrap
                                )

                            is ConversationDiffEntry.Fold -> if (entry.fold in opened) {
                                entry.lines.forEach { ConversationDiffLine(it.row, wrap = wrap) }
                            } else {
                                DisableSelection {
                                    Fold(entry.lines.size) { opened += entry.fold }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun Fold(lines: Int, onOpen: () -> Unit) {
    val toggle = rememberReaderToggle()
    Text(
        text = pluralStringResource(
            R.plurals.conversation_unchanged_lines,
            lines,
            NumberFormat.getIntegerInstance().format(lines)
        ),
        modifier = toggle.place
            .fillMaxWidth()
            .clickable(role = Role.Button) {
                toggle(opens = true)
                onOpen()
            }
            .heightIn(min = 24.dp)
            .wrapContentHeight(Alignment.CenterVertically)
            .padding(horizontal = 10.dp),
        style = diffStyle(),
        color = LpmTheme.colors.secondaryLabel,
        maxLines = 1
    )
}

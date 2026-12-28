package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.rememberReaderToggle
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationChanges
import cx.lpm.mobile.core.model.TurnUndo
import cx.lpm.mobile.core.model.UndoTarget
import cx.lpm.mobile.core.ui.diff.DiffStat
import cx.lpm.mobile.feature.terminal.R

private const val FOLDED_FILES = 5

/**
 * The files a turn changed, each with its folder before its name, opening what the turn's
 * edits did to it under its row, read only then; the file itself is the icon at its end.
 * The first few show until the reader asks for all. With [undo], what the turn did to one of
 * them can be taken back alone, [held] while the agent works.
 */
@Composable
internal fun ConversationChangesCard(
    changes: ConversationChanges,
    actions: ConversationActions,
    modifier: Modifier = Modifier,
    undo: TurnUndo? = null,
    held: Boolean = false
) {
    var expanded by rememberSaveable { mutableStateOf(false) }
    var opened by rememberSaveable { mutableStateOf(emptySet<String>()) }
    val toggle = rememberReaderToggle(foot = true)
    val colors = LpmTheme.colors
    val count = changes.files.size
    val shown = if (expanded) changes.files else changes.files.take(FOLDED_FILES)
    val title = pluralStringResource(R.plurals.conversation_files_changed, count, count)
    val spokenCounts = stringResource(
        R.string.conversation_changes,
        "${changes.added}",
        "${changes.removed}"
    )
    Column(
        modifier
            .fillMaxWidth()
            .background(colors.label.copy(alpha = 0.05f), RoundedCornerShape(12.dp))
            .padding(horizontal = 12.dp)
    ) {
        Row(
            Modifier
                .fillMaxWidth()
                .heightIn(min = 36.dp)
                .clearAndSetSemantics { contentDescription = "$title, $spokenCounts" },
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = title,
                modifier = Modifier.weight(1f),
                style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
                color = colors.label
            )
            DiffStat(changes.added, changes.removed)
        }
        shown.forEach { file ->
            Divider()
            val inProject = actions.projectPath(file.path)
            val folds = file.edits.isNotEmpty()
            val open = folds && file.path in opened
            ConversationChangedFileRow(
                file = file,
                folder = inProject?.substringBeforeLast('/', "")?.let {
                    if (it.isEmpty()) it else "$it/"
                }.orEmpty(),
                open = if (folds) open else null,
                onTap = {
                    when {
                        !folds -> actions.onReview(inProject)
                        open -> opened = opened - file.path
                        else -> opened = opened + file.path
                    }
                },
                onOpen = { actions.onOpenPath(file.path) },
                undo = if (undo != null && !file.undone && actions.onUndoFile != null) {
                    {
                        ConversationUndoFileButton(
                            undo,
                            UndoTarget.File(file.path, file.name, inProject ?: file.path),
                            actions,
                            held
                        )
                    }
                } else {
                    null
                }
            )
            if (open) {
                Column(
                    Modifier.fillMaxWidth().padding(bottom = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    file.edits.forEach { edit ->
                        key(edit.id) { ConversationChangedFileEdit(edit, file.path, actions) }
                    }
                    LinkButton(
                        text = stringResource(R.string.conversation_open_diff),
                        onClick = { actions.onReview(inProject) },
                        textStyle = LpmTheme.typography.footnote.copy(
                            fontWeight = FontWeight.SemiBold
                        )
                    )
                }
            }
        }
        if (count > FOLDED_FILES) {
            Divider()
            Box(Modifier.heightIn(min = 36.dp), contentAlignment = Alignment.CenterStart) {
                LinkButton(
                    text = if (expanded) {
                        stringResource(R.string.conversation_show_less)
                    } else {
                        stringResource(R.string.conversation_show_all_files, "$count")
                    },
                    onClick = { toggle.flip(expanded) { expanded = it } },
                    modifier = toggle.place,
                    color = colors.secondaryLabel,
                    textStyle = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.SemiBold)
                )
            }
        }
    }
}

@Composable
private fun Divider() {
    Box(
        Modifier
            .fillMaxWidth()
            .height(0.5.dp)
            .background(LpmTheme.colors.separator)
    )
}

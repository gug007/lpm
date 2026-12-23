package cx.lpm.mobile.feature.git.review

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.GlassCapsuleButton
import cx.lpm.mobile.core.designsystem.component.GlassIconButton
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.component.ListLeadingSlot
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.CommitChange
import cx.lpm.mobile.core.model.CommitFileChanges
import cx.lpm.mobile.core.model.ticked
import cx.lpm.mobile.core.ui.diff.DiffBlockKind
import cx.lpm.mobile.core.ui.diff.DiffColors
import cx.lpm.mobile.core.ui.diff.DiffStat
import cx.lpm.mobile.core.ui.diff.ParsedDiff
import cx.lpm.mobile.core.ui.diff.WrappedDiffCodeBlock
import cx.lpm.mobile.core.ui.diff.rememberDiffColors
import cx.lpm.mobile.feature.git.R
import cx.lpm.mobile.feature.git.ui.SheetBar

/**
 * One file's changes, each to include in the commit or leave for later (iOS
 * `GitCommitChangesPage`), pushed from the commit sheet's file list.
 */
@Composable
internal fun CommitChangesPage(file: CommitFile, picking: CommitPicking, onBack: () -> Unit) {
    val path = file.file.path
    val states = remember(picking, path) { picking.changes(path) }
    val state by states.collectAsStateWithLifecycle(FileChangesState.Loading)
    DisposableEffect(picking, path) { onDispose { picking.lookedAt(path) } }
    Column(Modifier.fillMaxSize()) {
        SheetBar(
            title = file.file.name,
            leading = {
                GlassIconButton(
                    icon = painterResource(DesignR.drawable.ic_arrow_back_ios_new),
                    contentDescription = stringResource(R.string.back),
                    onClick = onBack
                )
            },
            trailing = {
                val label = if (file.whole) {
                    R.string.git_commit_deselect_all
                } else {
                    R.string.git_commit_select_all
                }
                GlassCapsuleButton(
                    text = stringResource(label),
                    onClick = { picking.include(path, !file.whole) },
                    enabled = state != FileChangesState.Loading
                )
            }
        )
        when (val shown = state) {
            is FileChangesState.Changes -> ChangesList(
                file = file,
                shown = shown,
                onToggle = { picking.toggle(path, shown.file, it) },
                modifier = Modifier.weight(1f)
            )

            else -> Column(Modifier.padding(top = ListDefaults.ContentTopPadding)) {
                ListSection {
                    if (shown == FileChangesState.Whole) {
                        ListRow { Note(stringResource(R.string.git_commit_whole_only)) }
                    } else {
                        val failed = (shown as? FileChangesState.Failed)?.message
                        FileNoteRow(
                            failed?.let(FileNote::Failed) ?: FileNote.Loading,
                            onRetry = picking::retry
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun ChangesList(
    file: CommitFile,
    shown: FileChangesState.Changes,
    onToggle: (Int) -> Unit,
    modifier: Modifier = Modifier
) {
    val ticked = shown.file.ticked(file.pick, file.selected)
    val colors = rememberDiffColors()
    LazyColumn(
        modifier = modifier,
        contentPadding = PaddingValues(top = ListDefaults.ContentTopPadding, bottom = 24.dp)
    ) {
        itemsIndexed(shown.file.changes) { i, change ->
            val summary: (@Composable () -> Unit)? =
                if (i == 0) ({ Note(summary(ticked.size, shown.file)) }) else null
            ListSection(headerContent = summary) {
                ChangeRow(change, i in ticked) { onToggle(i) }
                ChangeLines(shown.parsed[i], colors, Modifier.alpha(if (i in ticked) 1f else 0.5f))
            }
        }
    }
}

@Composable
private fun ChangeRow(change: CommitChange, ticked: Boolean, onToggle: () -> Unit) {
    val label = stringResource(R.string.git_commit_change, change.newStart)
    val value = stringResource(
        if (ticked) R.string.git_commit_included else R.string.git_commit_excluded
    )
    ListRow(
        onClick = onToggle,
        modifier = Modifier.semantics(mergeDescendants = true) {
            contentDescription = label
            stateDescription = value
        },
        leadingSlot = ListLeadingSlot(width = 24.dp, spacing = 12.dp),
        leading = { CommitCheckmark(if (ticked) CommitTick.All else CommitTick.None) },
        trailing = {
            DiffStat(change.added.size, change.removed.size, Modifier.padding(start = 8.dp))
        }
    ) {
        Text(
            text = stringResource(R.string.git_commit_change_line, change.newStart),
            style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
            color = LpmTheme.colors.label,
            modifier = Modifier.weight(1f)
        )
    }
}

@Composable
private fun ChangeLines(parsed: ParsedDiff, colors: DiffColors, modifier: Modifier = Modifier) {
    var all by rememberSaveable { mutableStateOf(false) }
    val blocks = remember(parsed) { parsed.blocks.filter { it.kind == DiffBlockKind.Code } }
    Column(modifier) {
        (if (all) blocks else blocks.take(SHOWN_BLOCKS)).forEach {
            WrappedDiffCodeBlock(it, colors, Modifier.fillMaxWidth())
        }
        if (!all && blocks.size > SHOWN_BLOCKS) {
            ShowAllRow(ReviewRow.ShowAll("", blocks.sumOf { it.lineCount }), { all = true })
        }
    }
}

@Composable
private fun Note(text: String) {
    Text(
        text = text,
        style = LpmTheme.typography.footnote,
        color = LpmTheme.colors.secondaryLabel
    )
}

/** "1 of 2 changes goes in. The rest stays uncommitted." */
@Composable
private fun summary(ticked: Int, file: CommitFileChanges): String {
    val total = file.changes.size
    if (ticked == total) return stringResource(R.string.git_commit_changes_all, total)
    val left = total - ticked
    val text = if (ticked == 0) {
        stringResource(R.string.git_commit_changes_none, total)
    } else {
        stringResource(
            R.string.git_commit_changes_some,
            pluralStringResource(R.plurals.git_commit_changes_in, ticked, ticked, total),
            pluralStringResource(R.plurals.git_commit_changes_rest, left)
        )
    }
    if (!file.modeChanged) return text
    val mode = stringResource(R.string.git_commit_changes_mode)
    return stringResource(R.string.git_commit_changes_some, text, mode)
}

/** A change is one row of the list, so a long one is laid out whole only when asked for. */
private const val SHOWN_BLOCKS = 4

package cx.lpm.mobile.feature.projects.prreview

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.LocalTabBarRoom
import cx.lpm.mobile.core.designsystem.component.underTabBar
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.PictureReview
import cx.lpm.mobile.core.model.PrFile
import cx.lpm.mobile.core.model.PrLineNote
import cx.lpm.mobile.core.navigation.PrFilesKey
import cx.lpm.mobile.core.ui.diff.DiffBlockKind
import cx.lpm.mobile.core.ui.diff.DiffLine
import cx.lpm.mobile.core.ui.diff.DiffLineRow
import cx.lpm.mobile.core.ui.diff.HunkSeparator
import cx.lpm.mobile.core.ui.diff.LineNoteCard
import cx.lpm.mobile.core.ui.diff.ParsedDiff
import cx.lpm.mobile.core.ui.diff.marker
import cx.lpm.mobile.core.ui.diff.noteSpot
import cx.lpm.mobile.core.ui.diff.rememberDiffColors
import cx.lpm.mobile.core.ui.picture.ChangedPictureView
import cx.lpm.mobile.core.ui.picture.ChangedPictures
import cx.lpm.mobile.feature.projects.R

/**
 * The line a note goes on: the new file's for an added or unchanged line, the old
 * file's for a removed one, as GitHub's review comments name them.
 */
internal data class PrNoteTarget(
    val path: String,
    val line: Int,
    val side: PrLineNote.Side,
    val code: String,
    /** The commit the line was shown at. */
    val commit: String
) {
    val id: String get() = "$path\u0000${side.wire}\u0000$line"

    companion object {
        fun of(path: String, line: DiffLine, commit: String): PrNoteTarget? {
            val (side, number) = line.noteSpot ?: return null
            return PrNoteTarget(path, number, side, line.kind.marker + line.text, commit)
        }
    }
}

/**
 * A pull request's files as GitHub has them, every line its own row (iOS
 * `PrFilesScreen`): tap one to leave a note under it, which goes with your review. A
 * file's header folds it, and marking it viewed folds it away until it changes.
 */
@Composable
fun PrFilesRoute(
    key: PrFilesKey,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
    viewModel: PullRequestViewModel =
        hiltViewModel<PullRequestViewModel, PullRequestViewModel.Factory>(
            creationCallback = { it.create(key.project, key.number, key.session) }
        )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val parsed by viewModel.parsed.collectAsStateWithLifecycle()
    LaunchedEffect(Unit) { viewModel.openedFiles() }
    LaunchedEffect(state.ready) {
        if (state.ready && state.files == null) viewModel.loadFiles()
    }
    var folds by remember { mutableStateOf(emptyMap<String, Boolean>()) }
    var editing by remember { mutableStateOf<PrNoteTarget?>(null) }
    Column(
        modifier
            .fillMaxSize()
            .background(LpmTheme.colors.systemBackground)
    ) {
        PrTopBar(title = stringResource(R.string.pr_files_changed), onBack = onBack)
        LazyColumn(
            Modifier.underTabBar().fillMaxSize(),
            contentPadding = PaddingValues(bottom = 24.dp + LocalTabBarRoom.current)
        ) {
            val files = state.files
            val error = state.filesError
            when {
                files != null -> fileItems(
                    state = state,
                    files = files,
                    parsed = parsed,
                    folds = folds,
                    onToggle = { path, folded -> folds = folds + (path to !folded) },
                    onViewedToggle = { file ->
                        folds = folds - file.path
                        viewModel.toggleViewed(file)
                    },
                    onEdit = { editing = it },
                    pictures = viewModel.pictures,
                    number = key.number
                )

                error != null -> item(key = "error") { PrErrorRow(error, viewModel::loadFiles) }

                else -> item(key = "loading") {
                    PrLoadingRow(stringResource(R.string.pr_loading_diff))
                }
            }
        }
    }
    editing?.let { target ->
        PrNoteSheet(
            target = target,
            existing = state.notes.firstOrNull { it.id == target.id },
            onSave = { viewModel.setNote(it, target.commit) },
            onDismiss = { editing = null }
        )
    }
}

@OptIn(ExperimentalFoundationApi::class)
private fun LazyListScope.fileItems(
    state: PullRequestUiState,
    files: List<PrFile>,
    parsed: ParsedFiles,
    folds: Map<String, Boolean>,
    onToggle: (path: String, folded: Boolean) -> Unit,
    onViewedToggle: (PrFile) -> Unit,
    onEdit: (PrNoteTarget) -> Unit,
    pictures: ChangedPictures,
    number: Int
) {
    if (state.filesMore) {
        item(key = "more") {
            PrNoteLine(
                DesignR.drawable.ic_format_list_bulleted,
                pluralStringResource(R.plurals.pr_files_more, files.size, files.size)
            )
        }
    }
    files.forEach { file ->
        val notes = state.notes.filter { it.path == file.path }
        val viewed = file.path in state.viewed
        val closed = folds[file.path] ?: viewed
        stickyHeader(key = "header:${file.path}") {
            PrFileHeader(
                file = file,
                notes = notes.size,
                folded = closed,
                viewed = viewed,
                changedSinceViewed = file.path in state.changedSinceViewed,
                onToggle = { onToggle(file.path, closed) },
                onViewedToggle = { onViewedToggle(file) }
            )
        }
        if (closed) return@forEach
        val picture = if (file.binary) {
            pictures.of(
                path = file.path,
                status = file.status,
                oldPath = file.previousPath,
                review = PictureReview.PullRequest(number),
                stamp = state.filesCommit
            )
        } else {
            null
        }
        if (picture != null) {
            item(key = "picture:${file.path}") { ChangedPictureView(picture, pictures) }
        } else {
            fileContent(file, parsed, notes, onEdit)
        }
    }
}

private fun LazyListScope.fileContent(
    file: PrFile,
    files: ParsedFiles,
    notes: List<PrLineNote>,
    onEdit: (PrNoteTarget) -> Unit
) {
    val key = file.path
    val parsed = files.diffs[key]
    when {
        file.binary -> item(key = "binary:$key") {
            PrNoteLine(DesignR.drawable.ic_file_present, stringResource(R.string.pr_binary))
        }

        file.tooBig -> item(key = "big:$key") {
            PrNoteLine(DesignR.drawable.ic_content_cut, stringResource(R.string.pr_too_big))
        }

        file.diff.isEmpty() -> item(key = "empty:$key") {
            val renamed = file.previousPath
            PrNoteLine(
                DesignR.drawable.ic_description,
                if (renamed != null) {
                    stringResource(R.string.pr_renamed, renamed)
                } else {
                    stringResource(R.string.pr_no_changes)
                }
            )
        }

        parsed == null -> item(key = "loading:$key") {
            PrLoadingRow(stringResource(R.string.pr_loading_diff))
        }

        else -> {
            parsed.blocks.forEach { block ->
                if (block.kind == DiffBlockKind.Hunk) {
                    item(key = "hunk:$key:${block.id}") { HunkSeparator(block) }
                } else {
                    block.lines.forEach { line ->
                        val target = PrNoteTarget.of(key, parsed.lines[line.id], files.commit)
                        val note = target?.let { t -> notes.firstOrNull { it.id == t.id } }
                        item(key = "line:$key:${line.id}") {
                            DiffLineRow(
                                line = line,
                                colors = rememberDiffColors(),
                                noted = note != null,
                                hint = stringResource(
                                    if (note != null) {
                                        R.string.pr_line_hint_edit
                                    } else {
                                        R.string.pr_line_hint_new
                                    }
                                ),
                                onClick = target?.let { { onEdit(it) } }
                            )
                        }
                        if (note != null) {
                            item(key = "note:$key:${line.id}") {
                                LineNoteCard(
                                    title = stringResource(R.string.pr_your_note),
                                    text = note.body,
                                    spoken = stringResource(
                                        R.string.pr_note_spoken,
                                        note.line,
                                        note.body
                                    ),
                                    hint = stringResource(R.string.pr_note_hint),
                                    onEdit = { onEdit(target) }
                                )
                            }
                        }
                    }
                }
            }
            if (file.truncated) {
                item(key = "cut:$key") {
                    PrNoteLine(
                        DesignR.drawable.ic_content_cut,
                        stringResource(R.string.pr_truncated)
                    )
                }
            }
        }
    }
}

package cx.lpm.mobile.feature.git.review

import cx.lpm.mobile.core.data.git.FileChangesRead
import cx.lpm.mobile.core.data.git.GitDiffKey
import cx.lpm.mobile.core.data.git.GitExtrasStore
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.model.CommitCarry
import cx.lpm.mobile.core.model.CommitFileChanges
import cx.lpm.mobile.core.ui.diff.ParsedDiff
import cx.lpm.mobile.core.ui.diff.extension
import cx.lpm.mobile.feature.git.data.ReviewDraftsStore
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.transformLatest
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.withContext

/** What the changes page shows of its file. */
sealed interface FileChangesState {
    data object Loading : FileChangesState

    data class Failed(val message: String) : FileChangesState

    /** The file only goes in whole. */
    data object Whole : FileChangesState

    /** The file as it was read, and each change parsed to draw. */
    data class Changes(val file: CommitFileChanges, val parsed: List<ParsedDiff>) :
        FileChangesState
}

/** The commit sheet's ticks on one file's changes (iOS `GitCommitChangesPage`). */
class CommitPicking internal constructor(
    private val project: String,
    private val git: GitStore?,
    private val extras: GitExtrasStore?,
    private val drafts: ReviewDraftsStore?,
    private val dispatcher: CoroutineDispatcher
) {
    private val attempt = MutableStateFlow(0)

    /** The file's changes, read again whenever its diff changes so the ticks stay on them. */
    @OptIn(ExperimentalCoroutinesApi::class)
    fun changes(path: String): Flow<FileChangesState> {
        val key = GitDiffKey(project, path)
        val diffs = git?.state?.map { it.diffs[key]?.diff }?.distinctUntilChanged()
            ?: return flowOf(FileChangesState.Loading)
        var failed = false
        return combine(diffs, attempt, ::Pair).transformLatest {
            if (failed) emit(FileChangesState.Loading)
            val next = read(path)
            failed = next is FileChangesState.Failed
            emit(next)
        }
    }

    fun retry() = attempt.update { it + 1 }

    fun toggle(path: String, file: CommitFileChanges, index: Int) {
        drafts?.updateDraft(project) { it.toggleChange(path, file, index) }
    }

    fun include(path: String, included: Boolean) {
        drafts?.updateDraft(project) { it.include(path, included) }
    }

    /** The page closed: its ticks were seen. */
    fun lookedAt(path: String) {
        drafts?.updateDraft(project) { it.lookedAt(path) }
    }

    private suspend fun read(path: String): FileChangesState {
        val read = extras?.fileChanges(project, path) ?: return FileChangesState.Loading
        if (read is FileChangesRead.Failed) return FileChangesState.Failed(read.error)
        val file = (read as FileChangesRead.Done).file
        val parsed = withContext(dispatcher) {
            file?.changes.orEmpty().map { ParsedDiff.parse(it.diff, extension(path)) }
        }
        drafts?.updateDraft(project) { it.follow(path, file, CommitCarry.Text) }
        return if (file == null) FileChangesState.Whole else FileChangesState.Changes(file, parsed)
    }
}

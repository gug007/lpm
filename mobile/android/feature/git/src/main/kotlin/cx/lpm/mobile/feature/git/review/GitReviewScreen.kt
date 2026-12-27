package cx.lpm.mobile.feature.git.review

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.git.GitNextStep
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.GlassIconButton
import cx.lpm.mobile.core.designsystem.component.LpmTopBar
import cx.lpm.mobile.core.designsystem.component.ProminentButton
import cx.lpm.mobile.core.designsystem.component.SegmentedControl
import cx.lpm.mobile.core.designsystem.component.TopBarTitle
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.GitAbort
import cx.lpm.mobile.core.model.GitConflictFile
import cx.lpm.mobile.core.model.GitConflictOp
import cx.lpm.mobile.core.model.GitFile
import cx.lpm.mobile.core.model.PictureReview
import cx.lpm.mobile.core.model.ReviewComment
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.ui.diff.DiffBlockKind
import cx.lpm.mobile.core.ui.diff.DiffColors
import cx.lpm.mobile.core.ui.diff.DiffLine
import cx.lpm.mobile.core.ui.diff.HunkSeparator
import cx.lpm.mobile.core.ui.diff.rememberDiffColors
import cx.lpm.mobile.core.ui.picture.ChangedPictureView
import cx.lpm.mobile.core.ui.picture.ChangedPictures
import cx.lpm.mobile.feature.git.R
import cx.lpm.mobile.feature.git.ui.GitNoticeBanner
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** What the review screen's controls do. */
@Immutable
class ReviewActions(
    val back: () -> Unit = {},
    val refresh: () -> Unit = {},
    val retry: () -> Unit = {},
    val fileAppeared: (String) -> Unit = {},
    val retryDiff: (String) -> Unit = {},
    val toggleSelected: (String) -> Unit = {},
    val toggleCollapsed: (String) -> Unit = {},
    val toggleViewed: (String) -> Unit = {},
    val showAll: (String) -> Unit = {},
    val toggleWrap: () -> Unit = {},
    val toggleWhitespace: () -> Unit = {},
    val ask: (String) -> Unit = {},
    val openCommit: () -> Unit = {},
    val createPullRequest: () -> Unit = {},
    val undoDiscard: (id: String) -> Unit = {},
    /** The push notice's button: the branch's checks, or a pull request for it. */
    val nextStep: (GitNextStep) -> Unit = {},
    /** A file's "Discard Changes", confirmed: it goes back to the last commit, or away. */
    val discardFile: (GitFile) -> Unit = {},
    /** × on the kept draft over Commit. */
    val clearDraft: () -> Unit = {},
    /** The list scrolled to the file the screen opened on. */
    val focusShown: () -> Unit = {},
    /** The switch at the top: the uncommitted work or the branch's own changes. */
    val setScope: (ReviewScope) -> Unit = {},
    /** The Branch scope's open pull request, on GitHub. */
    val openPullRequest: (String) -> Unit = {},
    /** The merge-conflicts panel's buttons, and a file's in its "…". */
    val runConflictOp: (GitConflictOp) -> Unit = {},
    /** "Abort merge" or "Abort rebase", confirmed. */
    val abortMerge: (GitAbort) -> Unit = {},
    /** A conflicted file, opened at its first conflict. */
    val openConflict: (GitConflictFile) -> Unit = {},
    /** The unchanged lines left out at a gap, shown. */
    val openGap: (ReviewRow.Gap) -> Unit = {},
    /** A tap on a line of a file's changes: a new comment on it. */
    val commentOn: (path: String, line: DiffLine) -> Unit = { _, _ -> },
    val editComment: (ReviewComment) -> Unit = {},
    val sendComments: (TerminalInfo) -> Unit = {},
    /** The comments as the one message they'd go as, for Copy as Prompt. */
    val commentsPrompt: () -> String = { "" },
    val discardComments: () -> Unit = {}
)

/**
 * The Git review screen (iOS `GitReviewView`): "Changes" over the +A −D and a jump
 * menu, how many files changed and how many are viewed, then every changed file with
 * its whole diff under a bar that pins while it scrolls, and a pinned "Commit N
 * files" that opens the commit sheet, under the kept draft when there is one. Pull to
 * refresh. Opened on a file ([GitReviewUiState.focus]), it scrolls there once.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun GitReviewScreen(
    state: GitReviewUiState,
    refreshing: Boolean,
    modifier: Modifier = Modifier,
    actions: ReviewActions = ReviewActions(),
    listState: LazyListState = rememberLazyListState(),
    pictures: ChangedPictures? = null
) {
    val scope = rememberCoroutineScope()
    val headers = state.rows.filterIsInstance<ReviewRow.FileHeader>()
    FocusScroll(state, listState, actions.focusShown)
    Column(
        modifier
            .fillMaxSize()
            .background(LpmTheme.colors.systemBackground)
    ) {
        LpmTopBar(
            leading = {
                GlassIconButton(
                    icon = painterResource(DesignR.drawable.ic_arrow_back_ios_new),
                    contentDescription = stringResource(R.string.back),
                    onClick = actions.back
                )
            },
            trailing = {
                if (headers.isNotEmpty()) {
                    JumpMenu(
                        files = headers,
                        onJump = { path ->
                            val index = state.rows.indexOfFirst { it.key == "h:$path" }
                            if (index >= 0) scope.launch { listState.animateScrollToItem(index) }
                        }
                    )
                }
            }
        ) { ChangesTitle(state.added, state.removed) }
        if (state.scopes.size > 1) ScopePicker(state, actions.setScope)
        Box(Modifier.weight(1f)) {
            PullToRefreshBox(
                isRefreshing = refreshing,
                onRefresh = actions.refresh,
                modifier = Modifier.fillMaxSize()
            ) {
                ReviewList(
                    state = state,
                    actions = actions,
                    listState = listState,
                    pictures = pictures,
                    onViewedToggle = { header ->
                        val index = state.rows.indexOf(header)
                        val pinned = index >= 0 && listState.firstVisibleItemIndex > index
                        actions.toggleViewed(header.path)
                        // A bar pinned over its scrolled diff would collapse out from
                        // under the screen: it goes back to the top instead, the next
                        // file right below it.
                        if (!header.viewed && !header.collapsed && pinned) {
                            scope.launch { listState.scrollToItem(index) }
                        }
                    }
                )
                ReviewOverlayContent(state, actions)
            }
            GitNoticeBanner(
                notice = state.notice,
                modifier = Modifier.align(Alignment.TopCenter),
                onUndo = actions.undoDiscard,
                onNext = actions.nextStep
            )
        }
        state.comments?.let {
            ReviewCommentsBar(
                it,
                onSend = actions.sendComments,
                prompt = actions.commentsPrompt,
                onDiscard = actions.discardComments
            )
        }
        if (headers.isNotEmpty()) {
            when (state.scope) {
                ReviewScope.Uncommitted -> {
                    state.draft?.let { CommitDraftChip(it, onClear = actions.clearDraft) }
                    CommitBar(
                        selected = state.selectedCount,
                        committing = state.committing,
                        onClick = actions.openCommit
                    )
                }

                ReviewScope.LastTurn -> Unit

                ReviewScope.Branch -> if (state.ghCli) PullRequestBar(state.openPr, actions)
            }
        }
    }
}

/** What Changes reviews (iOS `ReviewScopePicker`). */
@Composable
private fun ScopePicker(state: GitReviewUiState, onSelect: (ReviewScope) -> Unit) {
    SegmentedControl(
        options = state.scopes.map { scope ->
            when (scope) {
                ReviewScope.Uncommitted -> stringResource(R.string.git_scope_uncommitted)

                ReviewScope.LastTurn ->
                    counted(stringResource(R.string.git_scope_turn), state.turnFiles)

                ReviewScope.Branch ->
                    counted(stringResource(R.string.git_scope_branch), state.branchFiles)
            }
        },
        selectedIndex = state.scopes.indexOf(state.scope),
        onSelect = { onSelect(state.scopes[it]) },
        modifier = Modifier
            .barBackground()
            .padding(horizontal = 16.dp, vertical = 8.dp)
    )
}

@Composable
private fun counted(scope: String, files: Int?): String =
    files?.let { stringResource(R.string.git_scope_files, scope, it) } ?: scope

/** The Branch scope's last step: its open pull request, or a new one. */
@Composable
private fun PullRequestBar(pr: OpenPullRequest?, actions: ReviewActions) {
    Column(
        Modifier.bottomBar()
    ) {
        ProminentButton(
            text = pr?.let { stringResource(R.string.git_branch_open_pr, it.number) }
                ?: stringResource(R.string.git_review_create_pr),
            icon = painterResource(DesignR.drawable.ic_merge),
            onClick = {
                if (pr !=
                    null
                ) {
                    actions.openPullRequest(pr.url)
                } else {
                    actions.createPullRequest()
                }
            }
        )
    }
}

/** Once the file the screen opened on is in the list, scroll it to the top. */
@Composable
private fun FocusScroll(state: GitReviewUiState, listState: LazyListState, onFinish: () -> Unit) {
    val focus = state.focus ?: return
    val rows by rememberUpdatedState(state.rows)
    val finish by rememberUpdatedState(onFinish)
    LaunchedEffect(focus) {
        delay(FOCUS_DELAY_MS)
        val index = rows.indexOfFirst { it.key == "h:$focus" }
        if (index >= 0) listState.animateScrollToItem(index)
        finish()
    }
}

@Composable
private fun ReviewList(
    state: GitReviewUiState,
    actions: ReviewActions,
    listState: LazyListState,
    pictures: ChangedPictures?,
    onViewedToggle: (ReviewRow.FileHeader) -> Unit
) {
    val colors = rememberDiffColors()
    LazyColumn(
        state = listState,
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(bottom = 24.dp)
    ) {
        state.rows.forEach { row ->
            if (row is ReviewRow.FileHeader) {
                stickyHeader(key = row.key, contentType = ReviewRow.FileHeader::class) {
                    LaunchedEffect(row.path) { actions.fileAppeared(row.path) }
                    FileHeaderBar(
                        row,
                        state.wrap,
                        actions,
                        onViewedToggle = { onViewedToggle(row) },
                        hidesWhitespace = state.hidesWhitespace,
                        canDiscard = state.canDiscardFiles,
                        discarding = state.discarding
                    )
                }
            } else {
                item(key = row.key, contentType = row::class) {
                    ReviewItem(row, state, actions, colors, pictures)
                }
            }
        }
    }
}

@Composable
private fun ReviewItem(
    row: ReviewRow,
    state: GitReviewUiState,
    actions: ReviewActions,
    colors: DiffColors,
    pictures: ChangedPictures?
) {
    when (row) {
        is ReviewRow.MergeConflicts -> MergeConflictsCard(row, actions)

        is ReviewRow.Summary -> ReviewSummary(row, state.commentHint)

        is ReviewRow.FileHeader -> Unit

        is ReviewRow.LooseComment ->
            ReviewCommentCard(row.comment, actions.editComment, loose = true)

        is ReviewRow.Block -> if (row.block.kind == DiffBlockKind.Hunk) {
            HunkSeparator(row.block)
        } else {
            CommentableDiffBlock(
                row,
                state.wrap,
                colors,
                onLine = { actions.commentOn(row.path, it) },
                onEdit = actions.editComment
            )
        }

        is ReviewRow.Gap -> HunkSeparator(
            gap = row.gap,
            context = row.block?.hunkContext.orEmpty(),
            indent = row.block?.indentHint ?: 0,
            loading = row.step?.failed == false,
            failed = row.step?.failed == true,
            onOpen = { actions.openGap(row) }
        )

        is ReviewRow.Note -> {
            val picture = pictures?.takeIf { row.note == FileNote.Binary }?.of(
                path = row.path,
                status = row.file.status,
                oldPath = row.file.oldPath,
                review = when (state.scope) {
                    ReviewScope.Uncommitted -> PictureReview.Working
                    ReviewScope.LastTurn -> state.turn ?: PictureReview.Working
                    ReviewScope.Branch -> PictureReview.Branch
                },
                stamp = row.file.stamp
            )
            if (picture != null) {
                ChangedPictureView(picture, pictures)
            } else {
                DiffNoteRow(row.note, onRetry = { actions.retryDiff(row.path) })
            }
        }

        is ReviewRow.ShowAll -> ShowAllRow(row, onClick = { actions.showAll(row.path) })

        ReviewRow.CreatePullRequest -> CreatePullRequestRow(actions.createPullRequest)
    }
}

/** "Changes" over the +A −D across every parsed file, GitHub-style. */
@Composable
private fun ChangesTitle(added: Int, removed: Int) {
    val title = stringResource(R.string.git_review_title)
    if (added == 0 && removed == 0) return TopBarTitle(title = title)
    TopBarTitle(
        title = title,
        subtitleContent = {
            val style = LpmTheme.typography.footnote.copy(
                fontWeight = FontWeight.SemiBold,
                fontFeatureSettings = "tnum"
            )
            // A stack of its own on iOS, a little looser than a navigation subtitle.
            Row(
                modifier = Modifier.padding(top = 3.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text(
                    stringResource(R.string.git_review_added, added),
                    style = style,
                    color = LpmTheme.colors.green
                )
                Text(
                    stringResource(R.string.git_review_removed, removed),
                    style = style,
                    color = LpmTheme.colors.red
                )
            }
        }
    )
}

private const val FOCUS_DELAY_MS = 300L

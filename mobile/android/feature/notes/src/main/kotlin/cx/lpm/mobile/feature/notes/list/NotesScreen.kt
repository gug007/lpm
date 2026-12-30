package cx.lpm.mobile.feature.notes.list

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ListHeaderStyle
import cx.lpm.mobile.core.designsystem.component.ListSectionHeader
import cx.lpm.mobile.core.designsystem.component.LocalTabBarRoom
import cx.lpm.mobile.core.designsystem.component.PlainListDefaults
import cx.lpm.mobile.core.designsystem.component.underTabBar
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.NoteChat
import cx.lpm.mobile.core.model.NoteSearchHit
import cx.lpm.mobile.core.ui.SharedWithLine
import cx.lpm.mobile.feature.notes.R
import cx.lpm.mobile.feature.notes.ui.NoteUndoBar
import cx.lpm.mobile.feature.notes.ui.NotesErrorBanner

/** What the list's rows, field and bar do. */
@Immutable
class NotesActions(
    val back: () -> Unit = {},
    val newChat: () -> Unit = {},
    val search: (String) -> Unit = {},
    val beginSearch: () -> Unit = {},
    val endSearch: () -> Unit = {},
    val open: (NoteChat) -> Unit = {},
    val openHit: (NoteSearchHit) -> Unit = {},
    val rename: (NoteChat) -> Unit = {},
    val pin: (NoteChat) -> Unit = {},
    val delete: (NoteChat) -> Unit = {},
    val dismissError: () -> Unit = {},
    val undoDelete: () -> Unit = {}
)

/**
 * A project's notebook (iOS `NotesScreen`): its chats, pinned ones and then newest
 * activity first, and a search across every note in them. A row or a hit opens that
 * chat's thread.
 * [searchActive] gives the bar's place to the search field.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun NotesScreen(
    state: NotesUiState,
    refreshing: Boolean,
    onRefresh: () -> Unit,
    modifier: Modifier = Modifier,
    searchActive: Boolean = false,
    actions: NotesActions = NotesActions()
) {
    Column(
        modifier
            .fillMaxSize()
            .background(LpmTheme.colors.systemBackground)
    ) {
        NotesTopBar(state, searchActive, actions)
        state.chatError?.let { NotesErrorBanner(it, actions.dismissError) }
        PullToRefreshBox(
            isRefreshing = refreshing,
            onRefresh = onRefresh,
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth()
        ) {
            LazyColumn(
                Modifier.underTabBar().fillMaxSize(),
                contentPadding = PaddingValues(
                    top = PlainListDefaults.TopInset,
                    bottom =
                        24.dp + LocalTabBarRoom.current
                )
            ) {
                if (state.searching) {
                    itemsIndexed(state.hits, key = { _, it -> "hit-" + it.hit.id }) { i, row ->
                        NoteHitRow(row, first = i == 0, onOpen = { actions.openHit(row.hit) })
                    }
                    if (state.others.isNotEmpty()) {
                        item(key = "others") {
                            ListSectionHeader(
                                stringResource(R.string.notes_other_projects),
                                Modifier.padding(top = 20.dp),
                                style = ListHeaderStyle.Title
                            )
                        }
                        itemsIndexed(
                            state.others,
                            key = { _, it -> "other-" + it.hit.project + "\n" + it.hit.id }
                        ) { i, row ->
                            NoteHitRow(row, first = i == 0, onOpen = { actions.openHit(row.hit) })
                        }
                    }
                } else {
                    state.sharedWith?.let { owner ->
                        item(key = "shared") {
                            SharedWithLine(stringResource(R.string.notes_shared_with, owner))
                        }
                    }
                    itemsIndexed(state.chats, key = { _, it -> "chat-" + it.chat.id }) { i, row ->
                        NoteChatRow(
                            row = row,
                            // The "Shared with" line hides its separators, the one above this too.
                            first = i == 0 && state.sharedWith == null,
                            onOpen = { actions.open(row.chat) },
                            onRename = { actions.rename(row.chat) },
                            onDelete = { actions.delete(row.chat) },
                            onPin = if (state.canPin) ({ actions.pin(row.chat) }) else null
                        )
                    }
                }
            }
            NotesOverlayView(state.overlay)
        }
        NoteUndoBar(state.deleting, actions.undoDelete)
    }
}

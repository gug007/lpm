package cx.lpm.mobile.feature.notes

import androidx.compose.runtime.Composable
import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.navigation.Navigator
import cx.lpm.mobile.core.navigation.NoteChatKey
import cx.lpm.mobile.core.navigation.NotesKey
import cx.lpm.mobile.core.navigation.OwnsBottomEdge
import cx.lpm.mobile.core.navigation.PlainGround
import cx.lpm.mobile.feature.notes.chat.NoteChatRoute
import cx.lpm.mobile.feature.notes.list.NotesRoute

/** A project's to-dos over the chat a note was saved from. */
typealias NoteTodosSheet =
    @Composable (project: String, session: SessionKey, onDismiss: () -> Unit) -> Unit

/** A project's notebook and one chat's thread. */
fun EntryProviderScope<NavKey>.notesEntries(navigator: Navigator, todosSheet: NoteTodosSheet) {
    entry<NotesKey>(metadata = PlainGround.metadata) { key ->
        NotesRoute(key = key, onNavigate = navigator::navigate, onBack = navigator::back)
    }
    entry<NoteChatKey>(metadata = OwnsBottomEdge.metadata) { key ->
        NoteChatRoute(key = key, onBack = navigator::back, todosSheet = todosSheet)
    }
}

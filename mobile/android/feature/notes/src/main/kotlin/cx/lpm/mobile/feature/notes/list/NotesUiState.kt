package cx.lpm.mobile.feature.notes.list

import androidx.compose.runtime.Immutable
import cx.lpm.mobile.core.data.projects.ProjectsState
import cx.lpm.mobile.core.model.NoteChat
import cx.lpm.mobile.core.model.NoteSearchHit
import cx.lpm.mobile.core.model.trimmingWhitespace
import cx.lpm.mobile.feature.notes.data.NotesSearchState
import cx.lpm.mobile.feature.notes.data.NotesState
import cx.lpm.mobile.feature.notes.data.notesKey
import cx.lpm.mobile.feature.notes.format.NotesClock

/** One chat in the list; an empty [title] reads "Untitled". */
@Immutable
data class NoteChatRowUi(
    val chat: NoteChat,
    val time: String,
    val busy: Boolean,
    /** Something written in it hasn't been sent. */
    val draft: Boolean = false
) {
    val title: String get() = chat.title
}

/** One search result; the hit's id is the note's, its chat is where it opens. */
@Immutable
data class NoteHitRowUi(
    val hit: NoteSearchHit,
    val time: String,
    /** The other project it's in, by display name. */
    val projectLabel: String? = null
)

/** What covers the list when it has nothing to show. */
sealed interface NotesOverlay {
    data object None : NotesOverlay

    data object Loading : NotesOverlay

    data class SearchFailed(val message: String) : NotesOverlay

    data class NoResults(val query: String) : NotesOverlay

    data class Unavailable(val message: String) : NotesOverlay

    data object Empty : NotesOverlay
}

@Immutable
data class NotesUiState(
    val project: String,
    val search: String = "",
    val chats: List<NoteChatRowUi> = emptyList(),
    val hits: List<NoteHitRowUi> = emptyList(),
    /** What the search finds in the other projects' notes. */
    val others: List<NoteHitRowUi> = emptyList(),
    /** The project whose notes these are, when this one is a copy: copies share them. */
    val sharedWith: String? = null,
    val overlay: NotesOverlay = NotesOverlay.None,
    /** A create in flight disables the new-chat button. */
    val creating: Boolean = false,
    /** A create, rename, pin or delete that failed, shown in the banner. */
    val chatError: String? = null,
    /** A chat the user just created, to open. */
    val created: NoteChat? = null,
    /** The Mac pins chats, so a row offers Pin to top or Unpin. */
    val canPin: Boolean = false,
    /** How many deleted notes Undo would bring back. */
    val deleting: Int = 0
) {
    val searching: Boolean get() = search.trimmingWhitespace().isNotEmpty()
}

/** What the list reads of the Mac's projects, kept from redrawing it on each status change. */
internal data class NotesProjects(
    val labels: Map<String, String> = emptyMap(),
    /** [NotesUiState.sharedWith]. */
    val sharedWith: String? = null
) {
    companion object {
        fun of(state: ProjectsState, project: String) = NotesProjects(
            labels = state.projects.associate { it.name to it.label.ifEmpty { it.name } },
            sharedWith = state.project(project)?.parentName?.takeIf { it.isNotEmpty() }
                ?.let(state::projectLabel)
        )
    }
}

internal fun notesUiState(
    project: String,
    search: String,
    notes: NotesState,
    found: NotesSearchState,
    clock: NotesClock,
    canPin: Boolean = false,
    drafts: Set<String> = emptySet(),
    projects: NotesProjects = NotesProjects()
): NotesUiState {
    val trimmed = search.trimmingWhitespace()
    val chats = notes.chatList(project)
    val hits = found.hits[project].orEmpty().filterNot { notes.isDeleted(project, it.id) }
    val others = found.others[project].orEmpty().filterNot { notes.isDeleted(it.project, it.id) }
    val overlay = when {
        trimmed.isNotEmpty() -> when {
            hits.isNotEmpty() || others.isNotEmpty() -> NotesOverlay.None

            project in found.loading -> NotesOverlay.Loading

            else -> found.error[project]?.let(NotesOverlay::SearchFailed)
                ?: NotesOverlay.NoResults(trimmed)
        }

        chats.isNotEmpty() -> NotesOverlay.None

        else -> notes.chatsError[project]?.let(NotesOverlay::Unavailable)
            ?: if (project !in notes.chatsLoaded) NotesOverlay.Loading else NotesOverlay.Empty
    }
    val createdId = notes.createdChatId[project]
    return NotesUiState(
        project = project,
        search = search,
        chats = chats.map { chat ->
            NoteChatRowUi(
                chat = chat,
                time = clock.relative(chat.updatedAt),
                busy = notesKey(project, chat.id) in notes.chatMutating,
                draft = chat.id in drafts
            )
        },
        hits = if (trimmed.isEmpty()) {
            emptyList()
        } else {
            hits.map { NoteHitRowUi(it, clock.relative(it.ts)) }
        },
        others = if (trimmed.isEmpty()) {
            emptyList()
        } else {
            others.map {
                val label = projects.labels[it.project] ?: it.project
                NoteHitRowUi(it, clock.relative(it.ts), label)
            }
        },
        sharedWith = projects.sharedWith,
        overlay = overlay,
        creating = project in notes.chatMutating,
        chatError = notes.chatError[project],
        created = createdId?.let { id -> chats.firstOrNull { it.id == id } },
        canPin = canPin,
        deleting = notes.deleting.size
    )
}

package cx.lpm.mobile.feature.memory.list

import androidx.compose.runtime.Immutable
import cx.lpm.mobile.core.data.projects.ProjectsState
import cx.lpm.mobile.core.model.HapticCue
import cx.lpm.mobile.core.model.MemorySearchHit
import cx.lpm.mobile.core.model.MemoryStage
import cx.lpm.mobile.feature.memory.data.MemoryState
import cx.lpm.mobile.feature.memory.data.memoryKey
import cx.lpm.mobile.feature.memory.format.MemorySharing
import cx.lpm.mobile.feature.memory.format.memoryLastAgent
import cx.lpm.mobile.feature.memory.format.memorySharing
import cx.lpm.mobile.feature.memory.format.memorySubtitle
import cx.lpm.mobile.feature.memory.format.relativeMemoryTime
import cx.lpm.mobile.feature.memory.search.MEMORY_SEARCH_FROM
import cx.lpm.mobile.feature.memory.search.MemorySearchRow
import cx.lpm.mobile.feature.memory.search.searched
import java.time.Instant

/** One session in the list: its title, what it's about, and who touched it when. */
@Immutable
data class MemoryRowUi(
    val name: String,
    val title: String,
    /** The goal's first line, or the name agents resume it by when that differs. */
    val subtitle: String,
    /** "claude · 2 hours ago": the last agent to remember, and when. */
    val stamp: String,
    /** Where its text says what was searched for, when neither line above does. */
    val found: String = "",
    /** Where the work stands; not in a search. */
    val stage: MemoryStage? = null
)

/** The search over the sessions: what was typed, and how far the Mac is with it. */
@Immutable
data class MemorySearchUi(
    /** There are enough sessions to search, or a search is on. */
    val shown: Boolean = false,
    val query: String = "",
    /** The Mac looks through the whole text of each session. */
    val inText: Boolean = false,
    val searching: Boolean = false,
    val error: String? = null,
    /** There are sessions, but none the search finds. */
    val none: Boolean = false
)

@Immutable
data class MemoryUiState(
    val project: String = "",
    /** The project these sessions belong to, by display name (the original for a copy). */
    val ownerLabel: String = "",
    val shared: Boolean = false,
    /** Who else loses a session deleted here. */
    val sharing: MemorySharing? = null,
    /** The sessions the search leaves; all of them while it's empty. */
    val rows: List<MemoryRowUi> = emptyList(),
    val search: MemorySearchUi = MemorySearchUi(),
    /** Nothing listed yet and no failure: the spinner, not the empty state. */
    val loading: Boolean = true,
    val error: String? = null,
    val deleteError: String? = null,
    val feedback: HapticCue? = null
) {
    fun titleOf(name: String): String = rows.firstOrNull { it.name == name }?.title ?: name
}

internal fun MemoryState.listState(
    project: String,
    projects: ProjectsState?,
    deleting: String?,
    now: Instant,
    search: MemorySearchUi = MemorySearchUi(),
    hits: List<MemorySearchHit>? = null
): MemoryUiState {
    val list = lists[project]
    val error = listError[project]
    val all = sessions(project)
    val rows = all.searched(search.query, hits).map { it.row(now, search.query) }
    return MemoryUiState(
        project = project,
        ownerLabel = ownerLabel(project, projects),
        shared = isShared(project),
        sharing = memorySharing(project, projects?.projects.orEmpty()),
        rows = rows,
        search = search.copy(
            shown = all.size >= MEMORY_SEARCH_FROM || search.query.isNotEmpty(),
            none = all.isNotEmpty() && rows.isEmpty()
        ),
        loading = list == null && error == null,
        error = error,
        deleteError = deleting?.let { deleteError[memoryKey(project, it)] },
        feedback = feedback
    )
}

/** This project's label, or its original's when it reads a copy's sessions. */
internal fun MemoryState.ownerLabel(project: String, projects: ProjectsState?): String {
    val owner = owner(project)
    if (owner.isEmpty() || owner == project) return projects?.project(project)?.label ?: project
    return projects?.project(owner)?.label ?: owner
}

private fun MemorySearchRow.row(now: Instant, query: String): MemoryRowUi {
    val agent = memoryLastAgent(session.content)
    val time = relativeMemoryTime(session.updatedAt, now)
    return MemoryRowUi(
        name = session.name,
        title = session.title,
        subtitle = memorySubtitle(session),
        stamp = if (agent.isEmpty()) time else "$agent · $time",
        found = found,
        stage = session.stage.takeIf { query.isEmpty() }
    )
}

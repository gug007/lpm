package cx.lpm.mobile.core.data.git

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.requestTurnDiffs
import cx.lpm.mobile.core.data.client.requestTurnFiles
import cx.lpm.mobile.core.data.session.GenerationTimeout
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.protocol.TurnDiffsReply
import cx.lpm.mobile.core.protocol.TurnFilesReply
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.update

/** The last turn's changes, for Changes' Last Turn scope: [GitExtrasStore]'s part. */
internal class GitTurns(
    private val session: MacSession,
    private val state: MutableStateFlow<GitExtrasState>
) {
    private val timeout = GenerationTimeout<String>(session.scope)

    // Those to read again once the answer on its way is in.
    private val again = mutableSetOf<String>()

    private val client: LpmClient? get() = session.client
    private val git: GitStore get() = session.store()

    val available: Boolean
        get() = client?.hostFeatures?.contains(LpmClient.GIT_LAST_TURN_FEATURE) == true

    fun load(project: String) {
        if (!available) return
        if (project in state.value.turnLoading) {
            again += project
            return
        }
        state.update {
            it.copy(turnLoading = it.turnLoading + project, turnErrors = it.turnErrors - project)
        }
        client?.requestTurnFiles(project)
        timeout.arm(project, LOAD_TIMEOUT_MS) {
            if (project !in state.value.turnLoading) return@arm
            state.update { s ->
                val lost = project to "Couldn't reach your Mac. Pull to refresh."
                s.copy(
                    turnLoading = s.turnLoading - project,
                    turnErrors = if (project in s.turnLoaded) s.turnErrors else s.turnErrors + lost
                )
            }
        }
    }

    fun apply(reply: TurnFilesReply) {
        val project = reply.project
        timeout.cancel(project)
        val before = state.value.turns[project]
        val error = reply.error
        state.update { s ->
            if (error != null) {
                s.copy(
                    turnLoading = s.turnLoading - project,
                    turnErrors = s.turnErrors + (project to error)
                )
            } else {
                s.copy(
                    turnLoading = s.turnLoading - project,
                    turnLoaded = s.turnLoaded + project,
                    turns = reply.turn?.let { s.turns + (project to it) } ?: (s.turns - project)
                )
            }
        }
        val moved = before?.base != reply.turn?.base || before?.head != reply.turn?.head
        if (error == null && moved) {
            val files = reply.turn?.files.orEmpty().map { it.path }.toSet()
            git.refreshDiffs(GitExtrasStore.turnKey(project), files)
        }
        if (again.remove(project)) load(project)
    }

    fun requestDiffs(project: String, paths: List<String>) {
        val turn = state.value.turns[project] ?: return
        client?.requestTurnDiffs(project, turn, paths)
    }

    fun apply(reply: TurnDiffsReply) {
        val key = GitExtrasStore.turnKey(reply.project)
        val turn = state.value.turns[reply.project]
        if (turn?.base == reply.base && turn.head == reply.head) {
            reply.entries.forEach { git.applyDiff(key, it.path, it.result, it.error) }
            return
        }
        // The turn went on while these were read: they're asked for again as it is now.
        for (entry in reply.entries) {
            git.forgetDiff(GitDiffKey(key, entry.path))
            if (turn?.files?.any { it.path == entry.path } == true) git.loadDiff(key, entry.path)
        }
    }

    /** The connection went, and the answers on their way with it. */
    fun reset() {
        timeout.cancelAll()
        again.clear()
    }

    private companion object {
        const val LOAD_TIMEOUT_MS = 30_000L
    }
}

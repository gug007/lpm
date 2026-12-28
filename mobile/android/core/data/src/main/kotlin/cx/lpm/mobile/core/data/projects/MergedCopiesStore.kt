package cx.lpm.mobile.core.data.projects

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.removeProject
import cx.lpm.mobile.core.data.client.removeProjects
import cx.lpm.mobile.core.data.client.requestMergedCopies
import cx.lpm.mobile.core.data.prefs.PreferenceKeys
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.MergedCopy
import cx.lpm.mobile.core.model.Project
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.serialization.builtins.MapSerializer
import kotlinx.serialization.builtins.serializer
import kotlinx.serialization.json.Json

data class MergedCopiesState(
    val copies: List<MergedCopy> = emptyList(),
    /** "Not now", by copy: the pull request it was said about. */
    val dismissed: Map<String, Int> = emptyMap(),
    /** How many times the Mac has answered. */
    val answers: Int = 0
)

/**
 * The live Mac's copies that have merged (iOS `MergedCopiesStore`): asked for while the
 * projects list is on screen, and right after a merge from here.
 */
class MergedCopiesStore(private val session: MacSession) : SessionStore {
    private val mutable = MutableStateFlow(MergedCopiesState())
    val state: StateFlow<MergedCopiesState> = mutable.asStateFlow()
    private var answeredAt: Long? = null

    override fun wire(client: LpmClient) {
        client.onMergedCopies = { reply ->
            if (client === session.client) {
                answeredAt = now
                mutable.update {
                    MergedCopiesState(
                        reply.copies,
                        savedDismissals()[mac].orEmpty(),
                        answers = it.answers + 1
                    )
                }
            }
        }
    }

    override fun reset() {
        answeredAt = null
        mutable.value = MergedCopiesState()
    }

    /**
     * Asks again at most once a minute, as the list comes and goes. [fresh]: a copy merged
     * just now, looked up whatever the Mac last found.
     */
    fun ask(fresh: String? = null) {
        if (fresh == null && answeredAt?.let { now - it < AGAIN_MS } == true) return
        val client = session.client ?: return
        if (LpmClient.MERGED_COPIES_FEATURE !in client.hostFeatures) return
        client.requestMergedCopies(fresh)
    }

    /** Asks at once about copies about to be removed. False when the Mac can't tell. */
    fun lookAgain(names: List<String>): Boolean {
        val client = session.client ?: return false
        if (LpmClient.MERGED_COPIES_FEATURE !in client.hostFeatures) return false
        // Merged ones are read again every time; only one of the others can be named.
        val known = state.value.copies.map { it.project }
        client.requestMergedCopies(names.firstOrNull { it !in known } ?: names.firstOrNull())
        return true
    }

    fun dismiss(projects: List<Project>) {
        val names = projects.map { it.name }.toSet()
        mutable.update { s ->
            val listed = s.copies.associate { it.project to it.number }
            s.copy(
                dismissed = s.dismissed.filterKeys { it in listed } +
                    listed.filterKeys { it in names }
            )
        }
        val macs = session.state.value.macs.map { it.localId }
        val saved = savedDismissals().filterKeys { it in macs } + (mac to state.value.dismissed)
        session.env.prefs.setString(
            PreferenceKeys.MERGED_COPIES_DISMISSED,
            Json.encodeToString(dismissals, saved)
        )
    }

    /**
     * Removes copies, whose folders are deleted on the Mac, and no longer offers the merged
     * ones among them. [keepsBranch]: a lone worktree's branch, and the commits on it, stay.
     */
    fun remove(projects: List<Project>, keepsBranch: Boolean) {
        val names = projects.map { it.name }
        session.store<ProjectsStore>().noteRemoving(projects)
        mutable.update { s -> s.copy(copies = s.copies.filterNot { it.project in names }) }
        if (names.size == 1) {
            session.client?.removeProject(names.single(), keepsBranch)
        } else {
            session.client?.removeProjects(names)
        }
    }

    private val now: Long get() = session.env.clock.millis()

    private val mac: String get() = session.state.value.activeMacId.orEmpty()

    /** Each saved Mac's, by its id. */
    private fun savedDismissals(): Map<String, Map<String, Int>> =
        session.env.prefs.string(PreferenceKeys.MERGED_COPIES_DISMISSED)?.let { raw ->
            runCatching { Json.decodeFromString(dismissals, raw) }.getOrNull()
        }.orEmpty()

    companion object {
        private val dismissals =
            MapSerializer(String.serializer(), MapSerializer(String.serializer(), Int.serializer()))

        /** As often as the desktop's sidebar looks. */
        const val EVERY_MS = 5 * 60_000L
        private const val AGAIN_MS = 55_000L
    }
}

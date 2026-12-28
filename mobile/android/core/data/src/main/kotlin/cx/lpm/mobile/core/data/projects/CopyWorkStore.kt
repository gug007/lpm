package cx.lpm.mobile.core.data.projects

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.mergeCopy
import cx.lpm.mobile.core.data.client.requestCopyMerge
import cx.lpm.mobile.core.data.client.requestCopySetupOutput
import cx.lpm.mobile.core.data.client.stopCopySetup
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.CopyMerge
import cx.lpm.mobile.core.model.CopyMergeOutcome
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.copyItem
import cx.lpm.mobile.core.model.leaving
import cx.lpm.mobile.core.protocol.CopyWorkReply
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** By copy. */
data class CopyWorkState(
    /** What a setup printed so far. */
    val output: Map<String, String> = emptyMap(),
    val stopping: Set<String> = emptySet(),
    /** What merging it into its original would bring. */
    val merges: Map<String, CopyMerge> = emptyMap(),
    val merging: Set<String> = emptySet(),
    /** How the last merge ended, until it's been read. */
    val outcomes: Map<String, CopyMergeOutcome> = emptyMap()
)

/**
 * What sets the live Mac's copies up, and what merging one into its original would bring
 * (iOS `CopyWorkStore`).
 */
class CopyWorkStore(private val session: MacSession) : SessionStore {
    private val mutable = MutableStateFlow(CopyWorkState())
    val state: StateFlow<CopyWorkState> = mutable.asStateFlow()

    /** The copies whose output is on screen. */
    private val reading = mutableSetOf<String>()
    private var following: Job? = null

    val canReadSetup: Boolean get() = offers(LpmClient.COPY_SETUP_FEATURE)
    val canMerge: Boolean get() = offers(LpmClient.COPY_MERGE_FEATURE)

    private fun offers(feature: String): Boolean =
        session.client?.hostFeatures?.contains(feature) == true

    override fun wire(client: LpmClient) {
        client.onCopyWork = { reply -> if (client === session.client) apply(reply) }
        if (following == null) {
            following = session.scope.launch {
                session.store<ProjectsStore>().state
                    .map { it.projects }
                    .distinctUntilChanged()
                    .collect(::projectsChanged)
            }
        }
    }

    override fun reset() {
        following?.cancel()
        following = null
        reading.clear()
        mutable.value = CopyWorkState()
    }

    /** Nobody can tell how a merge ended once the Mac is gone. */
    override fun onConnectionReset() = mutable.update {
        it.copy(merging = emptySet(), stopping = emptySet())
    }

    /** The Mac says once after each reading that there is more. */
    fun read(copy: String) {
        reading += copy
        session.client?.requestCopySetupOutput(copy)
    }

    fun stopReading(copy: String) {
        reading -= copy
    }

    fun stop(copy: String) {
        mutable.update { it.copy(stopping = it.stopping + copy) }
        session.client?.stopCopySetup(copy)
    }

    fun look(copy: String) {
        if (canMerge) session.client?.requestCopyMerge(copy)
    }

    fun merge(copy: String) {
        if (copy in state.value.merging) return
        mutable.update { it.copy(merging = it.merging + copy) }
        session.client?.mergeCopy(copy)
    }

    fun outcomeRead(copy: String) = mutable.update { it.copy(outcomes = it.outcomes - copy) }

    /** A setup that is over leaves nothing behind. */
    private fun projectsChanged(projects: List<Project>) {
        val running = projects.filter { it.setup != null }.map { it.name }.toSet()
        mutable.update { s ->
            s.copy(
                stopping = s.stopping intersect running,
                output = s.output.filterKeys { it in running || it in reading }
            )
        }
    }

    private fun apply(reply: CopyWorkReply) {
        val copy = reply.project
        when (reply) {
            is CopyWorkReply.Output -> reply.text?.let { text ->
                mutable.update { it.copy(output = it.output + (copy to text)) }
            }

            is CopyWorkReply.More -> if (copy in reading) read(copy)

            is CopyWorkReply.Stopped -> reply.error?.let { error ->
                mutable.update { it.copy(stopping = it.stopping - copy) }
                session.alerts.showError(error)
            }

            is CopyWorkReply.Merge -> mutable.update { s ->
                val merge = reply.merge
                s.copy(merges = if (merge == null) s.merges - copy else s.merges + (copy to merge))
            }

            is CopyWorkReply.Merged -> ended(reply)
        }
    }

    private fun ended(reply: CopyWorkReply.Merged) {
        val copy = reply.project
        val project = session.store<ProjectsStore>().state.value.project(copy)
        val snapshot = session.store<GitStore>().state.value.snapshots[copy]
        val error = reply.error
        mutable.update { s ->
            val outcome = when {
                reply.conflicts -> CopyMergeOutcome.Conflicts

                error != null -> CopyMergeOutcome.Failed(error)

                else -> CopyMergeOutcome.Merged(
                    s.merges[copy]?.leaving(snapshot)?.stays(project?.copyItem ?: "copy")
                )
            }
            s.copy(merging = s.merging - copy, outcomes = s.outcomes + (copy to outcome))
        }
        project?.parentName?.takeIf { it.isNotEmpty() }?.let(session.store<GitStore>()::load)
        look(copy)
    }
}

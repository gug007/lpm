package cx.lpm.mobile.core.data.commands

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.changeLpmCommandFolder
import cx.lpm.mobile.core.data.client.convertSkill
import cx.lpm.mobile.core.data.client.deleteLpmCommand
import cx.lpm.mobile.core.data.client.expandLpmCommand
import cx.lpm.mobile.core.data.client.moveOtherSkill
import cx.lpm.mobile.core.data.client.noteCommandUsed
import cx.lpm.mobile.core.data.client.requestLpmCommands
import cx.lpm.mobile.core.data.client.requestSkillChanges
import cx.lpm.mobile.core.data.client.requestSkillUpdates
import cx.lpm.mobile.core.data.client.saveLpmCommand
import cx.lpm.mobile.core.data.client.shareSkill
import cx.lpm.mobile.core.data.client.updateSkills
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.CommandRef
import cx.lpm.mobile.core.model.CommandScope
import cx.lpm.mobile.core.model.ExpandedCommand
import cx.lpm.mobile.core.model.LpmCommandLists
import cx.lpm.mobile.core.model.OtherSpot
import cx.lpm.mobile.core.model.SkillChanges
import cx.lpm.mobile.core.model.SkillUpdates
import cx.lpm.mobile.core.protocol.CommandFolderOp
import cx.lpm.mobile.core.protocol.LpmCommandsInbound
import java.util.UUID
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull

/** Both lists per project ("" outside one), and what is loading or failed. */
data class LpmCommandsState(
    val lists: Map<String, LpmCommandLists> = emptyMap(),
    val loading: Set<String> = emptySet(),
    /** Why a project's lists couldn't be read, while none were. */
    val loadError: Map<String, String> = emptyMap(),
    /** Bumped on every change push, so a `/` menu asks for its rows again. */
    val revision: Int = 0,
    /** Where the global list's other skills came from, as the Mac last said. */
    val updates: SkillUpdates? = null,
    /** The skills an update is running for. */
    val updating: Set<String> = emptySet()
)

/** What a request came back with: the reply, or the sentence saying why there is none. */
sealed interface CommandOutcome<out T> {
    data class Done<T>(val value: T) : CommandOutcome<T>

    data class Failed(val error: String) : CommandOutcome<Nothing>
}

/**
 * The user's lpm commands per project, and the requests that read, change and run
 * them (iOS `LpmCommandsStore`). Every verb runs on a worker on the Mac (an SSH
 * project's list is a round trip to its host), so replies pair with their request
 * by `reqId`.
 */
class LpmCommandsStore(private val session: MacSession) : SessionStore {
    private val mutable = MutableStateFlow(LpmCommandsState())
    val state: StateFlow<LpmCommandsState> = mutable.asStateFlow()

    private val client: LpmClient? get() = session.client
    private val waiting = mutableMapOf<String, CompletableDeferred<LpmCommandsInbound.Reply?>>()

    private var updatesLoading = false

    // Projects a screen is showing (counted, as a screen and its editor overlap), so
    // a change push or a reconnect refreshes just those.
    private val watched = mutableMapOf<String, Int>()

    /** The Mac can file other skills in folders and convert them. */
    val otherSkillsAvailable: Boolean
        get() = client?.hostFeatures?.contains(LpmClient.LPM_OTHER_SKILLS_FEATURE) == true

    /** The Mac can keep folders inside folders. */
    val nestedFoldersAvailable: Boolean
        get() = client?.hostFeatures?.contains(LpmClient.LPM_NESTED_FOLDERS_FEATURE) == true

    /** The Mac can share the global list's other skills and update them from their source. */
    val skillUpdatesAvailable: Boolean
        get() = client?.hostFeatures?.contains(LpmClient.LPM_SKILL_UPDATES_FEATURE) == true

    /** The Mac can say what a skill's newer version changes. */
    val skillChangesAvailable: Boolean
        get() = client?.hostFeatures?.contains(LpmClient.LPM_SKILL_CHANGES_FEATURE) == true

    /** The Mac keeps whether agents may use a skill on their own. */
    val skillAgentUseAvailable: Boolean
        get() = client?.hostFeatures?.contains(LpmClient.LPM_SKILL_AGENT_USE_FEATURE) == true

    /** The Mac keeps lpm commands: its `features` has "lpmCommands". */
    val available: Boolean
        get() = client?.hostFeatures?.contains(LpmClient.LPM_COMMANDS_FEATURE) == true

    /** A skill an automation's prompt starts with is filled in on each run. */
    val fillsAutomations: Boolean
        get() = available &&
            client?.hostFeatures?.contains(LpmClient.JOB_SKILLS_FEATURE) == true

    override fun wire(client: LpmClient) {
        client.onLpmCommands = ::receive
    }

    override fun reset() {
        failAll()
        watched.clear()
        mutable.value = LpmCommandsState()
    }

    /** The socket was replaced: nothing in flight can still answer. */
    override fun onConnectionReset() {
        failAll()
        mutable.update { it.copy(loading = emptySet()) }
        watched.keys.toList().forEach(::load)
    }

    /**
     * A screen shows [project]. The first one fetches its lists (nobody refreshed them
     * while none showed); one over it relies on the change push and pull to refresh.
     */
    fun open(project: String) {
        val count = (watched[project] ?: 0) + 1
        watched[project] = count
        if (count == 1 || project !in state.value.lists) load(project) else loadUpdates(project)
    }

    fun close(project: String) {
        val n = watched[project] ?: return
        if (n > 1) watched[project] = n - 1 else watched.remove(project)
    }

    fun load(project: String) {
        if (project in state.value.loading) return
        mutable.update {
            it.copy(loading = it.loading + project, loadError = it.loadError - project)
        }
        session.scope.launch {
            val outcome = request { c, reqId -> c.requestLpmCommands(project, reqId) }
            mutable.update { s ->
                val done = s.copy(loading = s.loading - project)
                when (outcome) {
                    is CommandOutcome.Done -> done.copy(
                        lists = outcome.value.lists?.let { s.lists + (project to it) } ?: s.lists
                    )

                    is CommandOutcome.Failed ->
                        if (project in s.lists) {
                            done
                        } else {
                            done.copy(
                                loadError = s.loadError + (project to readFailure(outcome.error))
                            )
                        }
                }
            }
            if (outcome is CommandOutcome.Done) loadUpdates(project)
        }
    }

    /**
     * Creates a command, or with [previous] edits that one: a new name, folder or list
     * moves its file.
     */
    suspend fun save(
        project: String,
        place: CommandRef,
        description: String,
        body: String,
        previous: CommandRef?,
        keepOutOfGit: Boolean? = null,
        agentsCanUse: Boolean? = null
    ): CommandOutcome<Unit> = change(project) { c, reqId ->
        c.saveLpmCommand(
            project,
            reqId,
            place,
            description,
            body,
            previous,
            keepOutOfGit,
            agentsCanUse
        )
    }

    suspend fun delete(project: String, target: CommandRef): CommandOutcome<Unit> =
        change(project) { c, reqId -> c.deleteLpmCommand(project, reqId, target) }

    /** Moves a skill not made in lpm: [OtherSpot] says where. */
    suspend fun moveOther(
        project: String,
        scope: CommandScope,
        name: String,
        spot: OtherSpot
    ): CommandOutcome<Unit> = change(project) { c, reqId ->
        c.moveOtherSkill(project, reqId, scope, name, spot.folder, spot.root)
    }

    /** Turns a skill not made in lpm into one of lpm's, or one of lpm's back. */
    suspend fun convert(
        project: String,
        scope: CommandScope,
        name: String,
        toLpm: Boolean
    ): CommandOutcome<Unit> = change(project) { c, reqId ->
        c.convertSkill(project, reqId, scope, name, toLpm)
    }

    /**
     * Asks where the global list's other skills came from. The Mac asks their sources at
     * most once an hour, so this is cheap to repeat.
     */
    fun loadUpdates(project: String) {
        if (!skillUpdatesAvailable || updatesLoading) return
        updatesLoading = true
        session.scope.launch {
            try {
                val outcome = request { c, reqId -> c.requestSkillUpdates(project, reqId) }
                val fresh = (outcome as? CommandOutcome.Done)?.value?.updates
                if (fresh != null) mutable.update { it.copy(updates = fresh) }
            } finally {
                updatesLoading = false
            }
        }
    }

    /** Shares a global skill not made in lpm with the person's other computers, or stops. */
    suspend fun share(project: String, name: String, shared: Boolean): CommandOutcome<Unit> =
        change(project) { c, reqId -> c.shareSkill(project, reqId, name, shared) }

    /** What a skill's newer version changes, read from its source by the Mac. */
    suspend fun changes(project: String, name: String): CommandOutcome<SkillChanges> = when (
        val outcome = request(CHANGES_TIMEOUT_MS) { c, reqId ->
            c.requestSkillChanges(project, reqId, name)
        }
    ) {
        is CommandOutcome.Done -> outcome.value.changes?.let { CommandOutcome.Done(it) }
            ?: CommandOutcome.Failed(DISCONNECTED)

        is CommandOutcome.Failed -> outcome
    }

    /**
     * Gets the newest version of each of [names] from its source; fails with the first one
     * that couldn't be updated.
     */
    suspend fun update(project: String, names: List<String>): CommandOutcome<Unit> {
        val asked = names.filter { it !in state.value.updating }.toSet()
        if (asked.isEmpty()) return CommandOutcome.Done(Unit)
        mutable.update { it.copy(updating = it.updating + asked) }
        try {
            val outcome = request(UPDATE_TIMEOUT_MS) { c, reqId ->
                c.updateSkills(project, reqId, asked.toList())
            }
            if (outcome is CommandOutcome.Failed) return outcome
            val reply = (outcome as CommandOutcome.Done).value
            reply.updates?.let { fresh -> mutable.update { it.copy(updates = fresh) } }
            return reply.failed.firstOrNull()?.let { CommandOutcome.Failed(it.error) }
                ?: CommandOutcome.Done(Unit)
        } finally {
            mutable.update { it.copy(updating = it.updating - asked) }
        }
    }

    suspend fun folder(
        project: String,
        op: CommandFolderOp,
        scope: CommandScope,
        name: String,
        newName: String? = null
    ): CommandOutcome<Unit> = change(project) { c, reqId ->
        c.changeLpmCommandFolder(project, reqId, op, scope, name, newName)
    }

    /**
     * What `/name args` sends in [cli], worked out by the Mac that holds the project: the
     * agent's own call for the skill when it can run it, else the prompt.
     */
    suspend fun expand(
        project: String,
        name: String,
        args: String,
        cli: String
    ): CommandOutcome<ExpandedCommand> = when (
        val outcome = request { c, reqId ->
            c.expandLpmCommand(project, reqId, name, args, cli)
        }
    ) {
        is CommandOutcome.Done ->
            CommandOutcome.Done(outcome.value.expanded ?: ExpandedCommand("", emptyList()))

        is CommandOutcome.Failed -> outcome
    }

    /** Counts a sent `/` command that isn't an lpm skill, for the menu's Most used. */
    fun noteCommandUsed(project: String, name: String) {
        val client = client ?: return
        if (LpmClient.LPM_COMMAND_USED_FEATURE in client.hostFeatures) {
            client.noteCommandUsed(project, name)
        }
    }

    private fun receive(frame: LpmCommandsInbound) {
        when (frame) {
            is LpmCommandsInbound.Reply -> waiting.remove(frame.reqId)?.complete(frame)
            is LpmCommandsInbound.Changed -> changed(frame.project)
        }
    }

    /**
     * A command or folder changed somewhere: in the global list ([project] ""), which
     * every project shows, or in [project]'s own. The lists on screen it touches are
     * fetched again.
     */
    private fun changed(project: String) {
        mutable.update { it.copy(revision = it.revision + 1) }
        watched.keys.filter { project.isEmpty() || it == project }.forEach(::load)
    }

    private suspend fun change(
        project: String,
        send: (LpmClient, String) -> Unit
    ): CommandOutcome<Unit> = when (val outcome = request(send = send)) {
        is CommandOutcome.Done -> {
            outcome.value.lists?.let { fresh ->
                mutable.update { it.copy(lists = it.lists + (project to fresh)) }
            }
            CommandOutcome.Done(Unit)
        }

        is CommandOutcome.Failed -> outcome
    }

    private suspend fun request(
        timeoutMs: Long = TIMEOUT_MS,
        send: (LpmClient, String) -> Unit
    ): CommandOutcome<LpmCommandsInbound.Reply> {
        val c = client ?: return CommandOutcome.Failed(DISCONNECTED)
        val reqId = UUID.randomUUID().toString()
        val reply = CompletableDeferred<LpmCommandsInbound.Reply?>()
        waiting[reqId] = reply
        val frame = try {
            send(c, reqId)
            withTimeoutOrNull(timeoutMs) { reply.await() } ?: return CommandOutcome.Failed(
                if (reply.isCompleted) DISCONNECTED else TIMED_OUT
            )
        } finally {
            waiting.remove(reqId)
        }
        return frame.error?.let { CommandOutcome.Failed(it) } ?: CommandOutcome.Done(frame)
    }

    private fun failAll() {
        waiting.values.forEach { it.complete(null) }
        waiting.clear()
    }

    companion object {
        const val TIMED_OUT = "The Mac didn't answer in time."
        const val DISCONNECTED = "Lost the connection to the Mac."
        private const val TIMEOUT_MS = 30_000L

        // An update runs the source's own tool, which can take minutes.
        private const val UPDATE_TIMEOUT_MS = 10 * 60_000L

        // It asks the skill's source, over the Mac's network.
        private const val CHANGES_TIMEOUT_MS = 90_000L

        private val REFUSED = Regex(
            "permission denied|access is denied|operation not permitted",
            RegexOption.IGNORE_CASE
        )

        /** Why the skills couldn't be read, as one plain sentence: never the Mac's raw error. */
        fun readFailure(error: String): String = when {
            error == TIMED_OUT || error == DISCONNECTED -> error
            REFUSED.containsMatchIn(error) -> "lpm isn't allowed to open the folder they're in."
            else -> "Something went wrong while opening their files."
        }
    }
}

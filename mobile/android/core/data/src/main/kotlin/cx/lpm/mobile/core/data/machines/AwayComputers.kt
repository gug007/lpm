package cx.lpm.mobile.core.data.machines

import cx.lpm.mobile.core.data.mac.MacRecord
import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.prefs.PreferenceKeys
import cx.lpm.mobile.core.demo.DemoServer
import cx.lpm.mobile.core.model.MachineTrouble
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.RemoteMachine
import cx.lpm.mobile.core.model.long
import cx.lpm.mobile.core.model.objects
import cx.lpm.mobile.core.model.string
import java.time.Clock
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/** A project last seen on another computer: names only, so nothing of it reads as live. */
data class SeenProject(val name: String, val label: String, val parentName: String) {
    constructor(p: Project) : this(p.name, p.label, p.parentName)

    fun toJson(): JsonObject = buildJsonObject {
        put("name", name)
        put("label", label)
        put("parentName", parentName)
    }

    val project: Project get() = Project.parse(toJson())
}

/** The projects last seen on a computer, and when they were last live. */
data class SeenComputer(val projects: List<SeenProject>, val at: Long)

data class AwayState(
    val seen: Map<String, SeenComputer> = emptyMap(),
    /** What a pressed Wake or Reconnect is doing, by section. */
    val trying: Map<String, MachineTrouble> = emptyMap()
)

/**
 * What this phone keeps of the other computers in the projects list for while one of them
 * is away (iOS `AwayComputers`): the projects it last saw there, and the step pressed to
 * bring it back until it's known how that went.
 */
class AwayComputers(private val prefs: AppPreferences, private val clock: Clock) {
    private val mutable = MutableStateFlow(AwayState())
    val state: StateFlow<AwayState> = mutable.asStateFlow()

    private val tries = mutableMapOf<String, Job>()
    private var read = false
    private var written: Map<String, SeenComputer> = emptyMap()

    /** Read what was kept, once the preferences are in. */
    fun load() {
        if (read || !prefs.isLoaded) return
        read = true
        written = decode(prefs.string(PreferenceKeys.AWAY_PROJECTS))
        mutable.update { it.copy(seen = written + it.seen) }
    }

    fun saw(projects: List<Project>, key: String) {
        load()
        val list = projects.map(::SeenProject)
        val now = clock.millis()
        val old = state.value.seen[key]
        if (old != null && old.projects == list && now - old.at < FRESH_FOR_MS) return
        write(state.value.seen + (key to SeenComputer(list, now)))
    }

    /** It was connected until now. */
    fun left(key: String) {
        val seen = state.value.seen[key] ?: return
        write(state.value.seen + (key to seen.copy(at = clock.millis())))
    }

    /** Forget every computer whose key [gone] picks. */
    fun forget(gone: (String) -> Boolean) {
        load()
        val kept = state.value.seen.filterKeys { !gone(it) }
        if (kept.size != state.value.seen.size) write(kept)
    }

    /**
     * The live Mac ([source]) listed its machines, and [before] is what it listed last:
     * remember what the connected ones hold, and drop the ones it no longer has.
     */
    fun listed(machines: List<RemoteMachine>, before: List<RemoteMachine>, source: String) {
        load()
        val connected = before.filter { it.isConnected }.map { it.slug }.toSet()
        for (m in machines) {
            val key = key(source, m.slug)
            if (m.isConnected) {
                m.projects?.let { saw(it, key) }
            } else if (m.slug in connected) {
                left(key)
            }
            settle(m.slug)
        }
        val keys = machines.map { key(source, it.slug) }.toSet()
        forget { it.startsWith("$source/") && it !in keys }
    }

    fun start(now: MachineTrouble, section: String, following: Job? = null) {
        settle(section)
        mutable.update { it.copy(trying = it.trying + (section to now)) }
        following?.let { tries[section] = it }
    }

    /** Whether the pressed step is still under way. */
    fun isTrying(now: MachineTrouble, section: String): Boolean = state.value.trying[section] == now

    /** It's known how the step went, so the computer speaks for itself again. */
    fun settle(section: String) {
        tries.remove(section)?.cancel()
        if (section in state.value.trying) {
            mutable.update { it.copy(trying = it.trying - section) }
        }
    }

    private fun write(seen: Map<String, SeenComputer>) {
        mutable.update { it.copy(seen = seen) }
        val kept = seen.filterKeys { !it.startsWith(DemoServer.SERVER_ID + "/") }
        if (kept == written) return
        written = kept
        val json = JsonObject(
            kept.mapValues { (_, computer) ->
                buildJsonObject {
                    put("projects", JsonArray(computer.projects.map { it.toJson() }))
                    put("at", computer.at)
                }
            }
        )
        prefs.setString(PreferenceKeys.AWAY_PROJECTS, json.toString())
    }

    private fun decode(raw: String?): Map<String, SeenComputer> {
        val stored = raw?.let { runCatching { Json.parseToJsonElement(it) }.getOrNull() }
        return (stored as? JsonObject).orEmpty().mapNotNull { (key, value) ->
            val o = value as? JsonObject ?: return@mapNotNull null
            val projects = o.objects("projects").orEmpty().map {
                SeenProject(
                    it.string("name").orEmpty(),
                    it.string("label").orEmpty(),
                    it.string("parentName").orEmpty()
                )
            }
            key to SeenComputer(projects, o.long("at") ?: 0)
        }.toMap()
    }

    companion object {
        /** How far behind "last seen" may lag while a computer stays connected. */
        private const val FRESH_FOR_MS = 5 * 60_000L

        /** A machine of the live Mac's is kept under that Mac, one paired here under itself. */
        fun key(source: String, slug: String): String = "$source/$slug"

        fun key(mac: MacRecord): String = mac.localId
    }
}

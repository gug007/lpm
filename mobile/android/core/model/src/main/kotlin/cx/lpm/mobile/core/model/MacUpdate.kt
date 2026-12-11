package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/** The lpm release a Mac runs, from its `paired` and `ready` frames. */
data class MacBuild(
    val version: String,
    /** Only a release build on macOS replaces itself, so only then can this phone update it. */
    val selfUpdate: Boolean
) {
    companion object {
        fun parse(o: JsonObject): MacBuild? {
            val version = o.string("version")?.ifEmpty { null } ?: return null
            return MacBuild(version = version, selfUpdate = o.bool("selfUpdate") ?: false)
        }
    }
}

/** Where an install on the Mac stands. Always the whole state, never a delta. */
data class MacUpdateStep(
    val phase: Phase,
    /** Whole percent while downloading; -1 until the size is known. */
    val progress: Int
) {
    enum class Phase(val rawValue: String) {
        Idle("idle"),
        Checking("checking"),
        Downloading("downloading"),
        Installing("installing")
        ;

        companion object {
            fun of(rawValue: String?): Phase? = entries.firstOrNull { it.rawValue == rawValue }
        }
    }

    companion object {
        fun parse(o: JsonObject): MacUpdateStep = MacUpdateStep(
            phase = Phase.of(o.string("phase").orEmpty()) ?: Phase.Idle,
            progress = o.int("progress") ?: -1
        )
    }
}

/**
 * The `updateCheck` reply: the newest release, and the install running now. A
 * failed check still says what the Mac is doing.
 */
data class MacUpdateCheck(
    val currentVersion: String?,
    val latestVersion: String?,
    val updateAvailable: Boolean,
    val error: String?,
    val step: MacUpdateStep,
    /** The Mac's agents keep running through the restart an update ends in. */
    val keepsAgents: Boolean = false,
    /** What that restart would do now; null from a Mac that predates it. */
    val restart: RestartImpact? = null,
    val scheduled: ScheduledUpdate? = null,
    val landed: LandedUpdate? = null
) {
    companion object {
        fun parse(o: JsonObject): MacUpdateCheck {
            val ok = o.bool("ok") ?: false
            return MacUpdateCheck(
                currentVersion = if (ok) o.string("currentVersion") else null,
                latestVersion = if (ok) o.string("latestVersion") else null,
                updateAvailable = ok && (o.bool("updateAvail") ?: false),
                error = if (ok) null else o.string("error") ?: "The check didn't go through.",
                step = MacUpdateStep.parse(o),
                keepsAgents = o.bool("keepsAgents") ?: false,
                restart = o.obj("restart")?.let(RestartImpact::parse),
                scheduled = o.obj("scheduled")?.let(ScheduledUpdate::parse),
                landed = o.obj("landed")?.let(LandedUpdate::parse)
            )
        }
    }
}

/** What the restart an update ends in would do to the work running on the Mac. */
data class RestartImpact(
    /** Agents mid-turn in terminals the terminal host runs: they carry on. */
    val keeps: Int = 0,
    val stops: List<Stop> = emptyList(),
    val waits: List<Wait> = emptyList(),
    /**
     * New terminals start in the host, so what stops is in older ones; false when Keep
     * terminals running is off.
     */
    val hosting: Boolean = true
) {
    /**
     * Agents mid-turn and other programs (an editor, ssh, a test run) in terminals lpm
     * runs itself: the restart stops them.
     */
    data class Stop(val project: String, val name: String, val agents: Int, val terminals: Int)

    /** A background action running, which runs inside lpm and ends with it. */
    data class Wait(
        val project: String,
        val name: String,
        /** The action's name, swapped for its label once read. */
        val action: String
    )

    companion object {
        fun parse(o: JsonObject): RestartImpact = RestartImpact(
            keeps = o.int("keeps") ?: 0,
            stops = o.objects("stops").orEmpty().map {
                Stop(
                    project = it.string("project").orEmpty(),
                    name = it.string("name").orEmpty(),
                    agents = it.int("agents") ?: 0,
                    terminals = it.int("terminals") ?: 0
                )
            },
            waits = o.objects("waits").orEmpty().map {
                Wait(
                    project = it.string("project").orEmpty(),
                    name = it.string("name").orEmpty(),
                    action = it.string("action").orEmpty()
                )
            },
            hosting = o.bool("hosting") ?: true
        )
    }
}

/** The install waiting on the Mac for its work to finish. */
data class ScheduledUpdate(
    val version: String,
    val stable: Boolean = true,
    /** "1 agent in api; 1 action in web"; empty once nothing holds it. */
    val waiting: String = ""
) {
    companion object {
        fun parse(o: JsonObject): ScheduledUpdate? {
            val version = o.string("version") ?: return null
            return ScheduledUpdate(
                version = version,
                stable = o.bool("stable") ?: true,
                waiting = o.string("waiting").orEmpty()
            )
        }
    }
}

/** The update lpm on the Mac came back from, told for ten minutes after. */
data class LandedUpdate(
    val from: String,
    val to: String,
    /** What the restart did to the work running then, when lpm installed the update itself. */
    val restart: Outcome? = null
) {
    data class Outcome(
        val kept: Int = 0,
        val stopped: Int = 0,
        val ended: Int = 0,
        val actions: Int = 0
    )

    companion object {
        fun parse(o: JsonObject): LandedUpdate? {
            val to = o.string("to") ?: return null
            return LandedUpdate(
                from = o.string("from").orEmpty(),
                to = to,
                restart = o.obj("restart")?.let {
                    Outcome(
                        kept = it.int("kept") ?: 0,
                        stopped = it.int("stopped") ?: 0,
                        ended = it.int("ended") ?: 0,
                        actions = it.int("actions") ?: 0
                    )
                }
            )
        }
    }
}

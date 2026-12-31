package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * Where a Talk plan starts its agent: in a new copy of the project, in a new worktree
 * of it, or in the project itself.
 */
enum class TalkPlace(val wire: String) {
    Copy("copy"),
    Worktree("worktree"),
    Here("here")
}

/**
 * A new agent with a task, a prompt for an agent already open in a tab, services and
 * actions in order, or two to four of those run in order. [title] names a part.
 */
enum class TalkKind(val wire: String, val title: String) {
    Agent("agent", "New agent"),
    Send("send", "Message"),
    Steps("steps", "Services"),
    Parts("parts", "")
}

/** When a plan runs: now, once the tab's agent finishes its turn, or at `at`. */
enum class TalkWhen(val wire: String) {
    Now("now"),
    Done("done"),
    At("at")
}

/** A new agent's plan run again; [Once] is "". */
enum class TalkRepeat(val wire: String) {
    Once(""),
    Daily("daily"),
    Weekdays("weekdays"),
    Weekly("weekly")
}

enum class TalkVerb(val wire: String, val title: String) {
    Start("start", "Start"),
    Stop("stop", "Stop"),
    Restart("restart", "Restart"),
    Action("action", "Run");

    companion object {
        val serviceVerbs = listOf(Start, Stop, Restart)
    }
}

/** One step of a steps plan. Empty [services] means every service the project has. */
data class TalkStep(
    val verb: TalkVerb,
    val project: String,
    val services: List<String> = emptyList(),
    val action: String = "",
    /** The action's button label. */
    val label: String = "",
    /** The command the action runs, as the Mac's config has it. */
    val cmd: String = "",
    /** The action opens a page in place of a command. */
    val opensPage: Boolean = false
) {
    companion object {
        fun parse(o: JsonObject): TalkStep? {
            val verb = TalkVerb.entries.firstOrNull { it.wire == o.string("do") } ?: return null
            return TalkStep(
                verb = verb,
                project = o.string("project").orEmpty(),
                services = o.strings("services").orEmpty(),
                action = o.string("action").orEmpty(),
                label = o.string("label").orEmpty(),
                cmd = o.string("cmd").orEmpty(),
                opensPage = o.bool("page") == true
            )
        }
    }
}

/** An agent's tab open on the Mac, which a send plan may go to. */
data class TalkTab(val key: String, val project: String, val label: String, val agent: String) {
    companion object {
        fun parse(o: JsonObject): TalkTab? {
            val key = o.string("key").orEmpty().ifEmpty { return null }
            return TalkTab(
                key = key,
                project = o.string("project").orEmpty(),
                label = o.string("label").orEmpty(),
                agent = o.string("agent").orEmpty()
            )
        }
    }
}

/**
 * What the Mac made of one spoken or typed request (`talkPlan`). The phone may change
 * most of it and sends the whole plan back with `talkRun`. Only from a Mac whose
 * `features` has "talk"; one that predates the kinds sends an agent plan that runs now.
 */
data class TalkPlan(
    /** Empty when the Mac couldn't tell which project was meant. */
    val project: String,
    val place: TalkPlace,
    val agent: String,
    val prompt: String,
    val label: String,
    val kind: TalkKind = TalkKind.Agent,
    /** A send plan's tab key. */
    val tab: String = "",
    val whenRun: TalkWhen = TalkWhen.Now,
    /** Epoch milliseconds, for [TalkWhen.At]. */
    val at: Long = 0,
    val repeat: TalkRepeat = TalkRepeat.Once,
    val steps: List<TalkStep> = emptyList(),
    /** A new agent's model and effort level; "" is the agent's default. */
    val model: String = "",
    val effort: String = "",
    /** A plan of several's plans, in the order they run. */
    val parts: List<TalkPlan> = emptyList(),
    /** A part's projects to pick from while its [project] is "". */
    val candidates: List<String> = emptyList()
) {
    /** Approve waits for what the plan acts on and something to tell the agent. */
    val canRun: Boolean
        get() {
            val told = prompt.trimmingWhitespace().isNotEmpty()
            return when (kind) {
                TalkKind.Agent -> project.isNotEmpty() && told
                TalkKind.Send -> tab.isNotEmpty() && told
                TalkKind.Steps -> steps.isNotEmpty()
                TalkKind.Parts -> parts.isNotEmpty() && parts.all { it.canRun }
            }
        }

    /** Saved as an automation (a new agent) or left in Send later (a message). */
    val later: Boolean
        get() = (kind == TalkKind.Agent || kind == TalkKind.Send) && whenRun == TalkWhen.At

    private val stepTotal: Int
        get() = when (kind) {
            TalkKind.Agent -> (if (place == TalkPlace.Here) 2 else 3) + (if (later) 1 else 0)
            TalkKind.Send -> 3
            TalkKind.Steps -> steps.size
            TalkKind.Parts -> parts.sumOf { it.stepTotal }
        }

    val stepCount: String
        get() = stepTotal.let { if (it == 1) "1 step" else "$it steps" }

    val placeTitle: String
        get() = when (place) {
            TalkPlace.Copy -> "Duplicate"
            TalkPlace.Worktree -> "Worktree"
            TalkPlace.Here -> "In"
        }

    /** The Start row: the agent, and where it starts when that isn't the project itself. */
    fun startLine(agent: String): String = when (place) {
        TalkPlace.Copy -> "$agent, in the copy"
        TalkPlace.Worktree -> "$agent, in the worktree"
        TalkPlace.Here -> agent
    }

    companion object {
        fun parse(o: JsonObject): TalkPlan? {
            val where = o.string("where")
            val place = TalkPlace.entries.firstOrNull { it.wire == where }
                ?: TalkPlace.Here.takeIf { o.containsKey("kind") }
                ?: return null
            return TalkPlan(
                project = o.string("project").orEmpty(),
                place = place,
                agent = o.string("agent").orEmpty(),
                prompt = o.string("prompt").orEmpty(),
                label = o.string("label").orEmpty(),
                kind =
                    TalkKind.entries.firstOrNull { it.wire == o.string("kind") } ?: TalkKind.Agent,
                tab = o.string("tab").orEmpty(),
                whenRun =
                    TalkWhen.entries.firstOrNull { it.wire == o.string("when") } ?: TalkWhen.Now,
                at = o.numberLong("at") ?: 0,
                repeat =
                    TalkRepeat.entries.firstOrNull { it.wire == o.string("repeat") }
                        ?: TalkRepeat.Once,
                steps = o.objects("steps").orEmpty().mapNotNull(TalkStep::parse),
                model = o.string("model").orEmpty(),
                effort = o.string("effort").orEmpty(),
                parts = o.objects("parts").orEmpty().mapNotNull(::parse),
                candidates = o.strings("candidates").orEmpty()
            )
        }
    }
}

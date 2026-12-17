package cx.lpm.mobile.core.watch

import kotlinx.serialization.Serializable

/** A Talk plan as the watch shows it before it is approved: what will happen, a step a row. */
@Serializable
data class WatchPlan(
    val id: String,
    val title: String,
    /** What the plan does, as a symbol: beside it among Talk's recents. */
    val icon: String,
    val steps: List<WatchStep>,
    val prompt: String = "",
    /** What approving will do, when that isn't plain. */
    val footnote: String = "",
    val canRun: Boolean,
    /** The run button, as the phone's plan sheet names it: Approve, or Schedule. */
    val button: String,
    /** What the plan lacks that the watch can choose: its project or its agent. */
    val pick: WatchPick? = null,
    /** The demo Mac's, so running it acts on nothing real. */
    val demo: Boolean = false
)

/** What the Mac answered a Talk question with ("is the agent done?"): a sentence and its lines. */
@Serializable
data class WatchAnswer(val title: String, val lines: List<String> = emptyList())

/** One row of a plan: a symbol (an SF Symbol's name, as iOS sends it) and a line. */
@Serializable
data class WatchStep(
    val icon: String,
    val text: String,
    /** The project or agent no one named, which [WatchPlan.pick] fills. */
    val missing: Boolean = false
)

/** The choices for what a plan lacks. */
@Serializable
data class WatchPick(
    /** "Project" or "Agent". */
    val title: String,
    val options: List<WatchOption>
)

@Serializable
data class WatchOption(
    /** The project's name or the tab's key, sent back as is. */
    val id: String,
    val title: String
)

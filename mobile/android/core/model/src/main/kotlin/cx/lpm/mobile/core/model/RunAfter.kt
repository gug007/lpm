package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * Something an action can wait for, as the Mac says it stands right now (iOS
 * `RunAfterOption`): CI passing on the checked-out branch, an agent at work
 * finishing, or another action running in the background ending.
 */
data class RunAfterOption(
    /** "ciPassed", "agentFinished" or "actionFinished". */
    val on: String,
    /** The branch, the agent's terminal, or the background run. */
    val target: String,
    /** "CI passes on main". */
    val label: String,
    /** "after CI": what the button wears while it waits. */
    val chip: String,
    /** "4 running". */
    val now: String,
    /** Nothing left to wait for, like CI that already passed. */
    val disabled: Boolean = false,
    /** On an `actionFinished` option, the action that's running. */
    val action: String = ""
) {
    val id: String get() = "$on:$target"

    /** Worded with the name the button shows for the action it waits on. */
    fun named(name: String): RunAfterOption = copy(label = "$name finishes", chip = "after $name")

    companion object {
        fun parse(o: JsonObject): RunAfterOption? {
            val on = o.string("on") ?: return null
            val target = o.string("target")?.takeIf { it.isNotEmpty() } ?: return null
            return RunAfterOption(
                on = on,
                target = target,
                label = o.string("label").orEmpty(),
                chip = o.string("chip").orEmpty(),
                now = o.string("now").orEmpty(),
                disabled = o.bool("disabled") ?: false,
                action = o.string("action").orEmpty()
            )
        }
    }
}

/** An action waiting to run once its option happens; the Mac holds the list (iOS `RunAfterWait`). */
data class RunAfterWait(
    val project: String,
    val action: String,
    val actionLabel: String,
    val on: String,
    val target: String,
    val label: String,
    val chip: String,
    val now: String,
    val inputValues: Map<String, String>,
    val armedAt: Long = 0
) {
    val key: String get() = key(project, action)

    fun waitsOn(option: RunAfterOption): Boolean = option.on == on && option.target == target

    companion object {
        fun key(project: String, action: String): String = "$project\u0000$action"

        fun of(
            project: String,
            action: Action,
            option: RunAfterOption,
            inputValues: Map<String, String>
        ) = RunAfterWait(
            project = project,
            action = action.name,
            actionLabel = action.shortName,
            on = option.on,
            target = option.target,
            label = option.label,
            chip = option.chip,
            now = option.now,
            inputValues = inputValues
        )

        fun parse(o: JsonObject): RunAfterWait? {
            val project = o.string("project") ?: return null
            val action = o.string("action") ?: return null
            val on = o.string("on") ?: return null
            val target = o.string("target") ?: return null
            return RunAfterWait(
                project = project,
                action = action,
                actionLabel = o.string("actionLabel").orEmpty(),
                on = on,
                target = target,
                label = o.string("label").orEmpty(),
                chip = o.string("chip").orEmpty(),
                now = o.string("now").orEmpty(),
                inputValues = o.stringMap("inputValues").orEmpty(),
                armedAt = o.numberLong("armedAt") ?: 0
            )
        }
    }
}

/**
 * A button whose tap runs a command can wait to run: not a group of them, a popup or
 * a mini app.
 */
val Action.canRunAfter: Boolean
    get() = cmd.isNotEmpty() && children.isEmpty() && type != "app" && app == null

/** "🚀 Release": the button's name without the live readings its label adds ("· v2.4.1 · 3d ago"). */
val Action.shortName: String
    get() {
        val first = label.ifEmpty { name }.split(" · ")[0].trimmingSpaces()
        val base = first.ifEmpty { name }
        return if (emoji.isEmpty()) base else "$emoji $base"
    }

/** "Patch, Stable": the answers a wait was given, as its questions offered them; a password is left out. */
fun Action.choicesText(values: Map<String, String>): String = inputs.mapNotNull { input ->
    val value = values[input.key]
    if (value.isNullOrEmpty() || input.isSecret) return@mapNotNull null
    val picked = input.options.firstOrNull { it.value == value } ?: return@mapNotNull value
    picked.label.split(" — ")[0].trimmingSpaces()
}.joinToString(", ")

/** Swift's `trimmingCharacters(in: .whitespaces)`: spaces and tabs, not newlines. */
private fun String.trimmingSpaces(): String =
    trim { it == '\t' || Character.getType(it).toByte() == Character.SPACE_SEPARATOR }

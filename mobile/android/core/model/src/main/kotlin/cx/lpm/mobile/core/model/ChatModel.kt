package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/** A model or a level a chat's agent can run on: "Opus", "High". */
data class ChatModelOption(val value: String, val label: String) {
    companion object {
        fun parse(o: JsonObject): ChatModelOption {
            val value = o.string("value").orEmpty()
            return ChatModelOption(value = value, label = o.string("label") ?: value)
        }
    }
}

/**
 * What a chat's agent runs on, with what the desktop's model menu lists for it: the models
 * it leads with, the ones it folds under More models, and the levels of the one that runs.
 */
data class ChatModel(
    val cli: String,
    /** Empty while the agent hasn't said. */
    val model: String = "",
    val effort: String = "",
    val label: String = "",
    val effortLabel: String = "",
    val models: List<ChatModelOption> = emptyList(),
    val more: List<ChatModelOption> = emptyList(),
    val efforts: List<ChatModelOption> = emptyList()
) {
    /** "Fable 5.2 · High"; empty while the agent hasn't said. */
    val summary: String
        get() = listOf(label, effortLabel).filter { it.isNotEmpty() }.joinToString(" · ")

    /**
     * Codex opens its model picker only between turns, and neither agent takes a command
     * while it asks something.
     */
    fun canSwitch(state: AgentState?): Boolean =
        state != AgentState.NeedsYou && !(cli == "codex" && state == AgentState.Working)

    companion object {
        fun parse(o: JsonObject): ChatModel? {
            val cli = o.string("cli")?.takeIf { it.isNotEmpty() } ?: return null
            return ChatModel(
                cli = cli,
                model = o.string("model").orEmpty(),
                effort = o.string("effort").orEmpty(),
                label = o.string("label").orEmpty(),
                effortLabel = o.string("effortLabel").orEmpty(),
                models = o.list("models", ChatModelOption::parse),
                more = o.list("more", ChatModelOption::parse),
                efforts = o.list("efforts", ChatModelOption::parse)
            )
        }
    }
}

/**
 * What a chat's agent runs on, for its "…" menu: [switching] while a pick is on its way to
 * the Mac, [enabled] while the link can carry one and the agent would take it.
 */
class ChatModelChoice(
    val running: ChatModel,
    val switching: Boolean,
    val enabled: Boolean,
    val onPickModel: (String) -> Unit,
    val onPickLevel: (String) -> Unit
)

/** What a chat's "…" menu switches about its agent; null leaves an item out. */
class ChatAgentChoices(val mode: AgentModeChoice?, val model: ChatModelChoice?)

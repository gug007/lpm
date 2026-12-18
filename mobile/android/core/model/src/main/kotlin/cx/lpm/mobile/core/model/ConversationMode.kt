package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * A permission mode an agent can be in or start in: "Plan First". `value` is empty for the
 * agent's own default.
 */
data class AgentModeOption(val value: String, val label: String) {
    companion object {
        fun parse(o: JsonObject): AgentModeOption {
            val value = o.string("value").orEmpty()
            return AgentModeOption(value = value, label = o.string("label") ?: value)
        }
    }
}

/**
 * The permission mode Claude Code is in, which the Mac reads off its screen
 * (agent_screen_mode.rs) and says with each frame while it can tell.
 */
data class ConversationMode(
    val now: AgentModeOption,
    /** The ones to switch to, none where the Mac only shows it. */
    val choices: List<AgentModeOption>
) {
    companion object {
        fun parse(o: JsonObject): ConversationMode? {
            val now = AgentModeOption.parse(o)
            if (now.value.isEmpty()) return null
            return ConversationMode(now, o.list("choices", AgentModeOption::parse))
        }
    }
}

/**
 * The mode a chat's agent is in, for its "…" menu: [switching] while a pick is on its way
 * to the Mac, [ready] while the link can carry one.
 */
class AgentModeChoice(
    val mode: ConversationMode,
    val switching: Boolean,
    val ready: Boolean,
    val onPick: (AgentModeOption) -> Unit
)

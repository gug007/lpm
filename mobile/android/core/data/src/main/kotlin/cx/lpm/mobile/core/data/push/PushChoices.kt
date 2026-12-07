package cx.lpm.mobile.core.data.push

import cx.lpm.mobile.core.model.objects
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.model.strings
import kotlinx.serialization.json.JsonObject

/**
 * A question's choices, as a `Waiting` alert carries them (iOS `AgentAlertChoices`,
 * PROTOCOL.md "Answering from a notification"): the question, the lines about it,
 * the choices one press answers and the text box an answer can be written in.
 */
data class PushChoices(
    val id: String,
    val question: String,
    val details: List<String>,
    val choices: List<Choice>,
    val inputKey: String?,
    val input: String
) {
    data class Choice(val key: String, val label: String, val description: String)

    /** "Claude — Which color do you prefer?" */
    fun headline(terminal: String): String {
        val asked = question.ifEmpty { "Agent is waiting for you" }
        return if (terminal.isEmpty()) asked else "$terminal — $asked"
    }

    /** The lines about the question, then each choice with what it means. */
    val text: String
        get() = (
            details + choices.map {
                if (it.description.isEmpty()) it.label else "${it.label}: ${it.description}"
            }
            ).joinToString("\n")

    /** "Type something…": the text box's button, named as the agent names it. */
    val inputTitle: String
        get() = input.trim().trimEnd('.', '…').ifEmpty { "Answer in words" } + "…"

    companion object {
        fun parse(o: JsonObject?): PushChoices? {
            o ?: return null
            val id = o.string("id")?.takeIf { it.isNotEmpty() } ?: return null
            val choices = o.objects("choices").orEmpty().mapNotNull { choice ->
                val key = choice.string("key")?.takeIf { it.isNotEmpty() } ?: return@mapNotNull null
                val label = choice.string("label")?.takeIf { it.isNotEmpty() }
                    ?: return@mapNotNull null
                Choice(key, label, choice.string("description").orEmpty())
            }
            if (choices.isEmpty()) return null
            return PushChoices(
                id = id,
                question = o.string("question").orEmpty(),
                details = o.strings("details").orEmpty().filter { it.isNotEmpty() },
                choices = choices,
                inputKey = o.string("inputKey")?.takeIf { it.isNotEmpty() },
                input = o.string("input").orEmpty()
            )
        }
    }
}

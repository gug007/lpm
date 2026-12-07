package cx.lpm.mobile.core.data.push

import cx.lpm.mobile.core.model.bool
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.model.strings
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * An automation's question, as its "Waiting for your answer" alert carries it (iOS
 * `AgentAlertAsk`, PROTOCOL.md "Answering an automation's question from a
 * notification"): one question that a press or a few words answer.
 */
data class PushAsk(
    val id: String,
    val question: String,
    val kind: Kind,
    val text: String,
    val yes: String = "Yes",
    val no: String = "No",
    val options: List<String> = emptyList(),
    val other: Boolean = false
) {
    enum class Kind(val wire: String) {
        Confirm("confirm"),
        Choice("choice"),
        Text("text")
    }

    /** One of its buttons: yes, no, an option by its place, or words written. */
    sealed interface Press {
        data object Yes : Press

        data object No : Press

        data class Pick(val index: Int) : Press

        data object Words : Press

        val wire: String
            get() = when (this) {
                Yes -> "yes"
                No -> "no"
                is Pick -> "pick:$index"
                Words -> "words"
            }

        companion object {
            fun of(wire: String?): Press? = when {
                wire == "yes" -> Yes

                wire == "no" -> No

                wire == "words" -> Words

                wire?.startsWith(
                    "pick:"
                ) == true -> wire.removePrefix("pick:").toIntOrNull()?.let(::Pick)

                else -> null
            }
        }
    }

    /** Its buttons, in order: yes and no, each option then words for `other`, or words. */
    val presses: List<Press>
        get() = when (kind) {
            Kind.Confirm -> listOf(Press.Yes, Press.No)

            Kind.Choice -> options.indices.map(Press::Pick) +
                listOfNotNull(Press.Words.takeIf { other })

            Kind.Text -> listOf(Press.Words)
        }

    /**
     * What `press` answers, as `answerJobQuestion` takes it: true or false, the
     * picked option's label, or the words written. Null for a press that answers
     * nothing.
     */
    fun answers(press: Press, text: String? = null): JsonObject? {
        val answer: JsonElement = when {
            press == Press.Yes && kind == Kind.Confirm -> JsonPrimitive(true)

            press == Press.No && kind == Kind.Confirm -> JsonPrimitive(false)

            press == Press.Words && kind != Kind.Confirm -> {
                val words = text?.trim()?.takeIf { it.isNotEmpty() } ?: return null
                if (kind ==
                    Kind.Choice
                ) {
                    JsonArray(listOf(JsonPrimitive(words)))
                } else {
                    JsonPrimitive(words)
                }
            }

            press is Press.Pick && kind == Kind.Choice ->
                JsonArray(listOf(JsonPrimitive(options.getOrNull(press.index) ?: return null)))

            else -> return null
        }
        return JsonObject(mapOf(question to answer))
    }

    companion object {
        /** The `actions` entry an alert offers its buttons with. */
        const val ACTION = "answerJob"

        fun parse(o: JsonObject?): PushAsk? {
            o ?: return null
            val id = o.string("id")?.takeIf { it.isNotEmpty() } ?: return null
            val question = o.string("question")?.takeIf { it.isNotEmpty() } ?: return null
            val kind = Kind.entries.firstOrNull { it.wire == o.string("type") } ?: return null
            val options = o.strings("options").orEmpty().filter { it.isNotEmpty() }
            if (kind == Kind.Choice && options.isEmpty()) return null
            return PushAsk(
                id = id,
                question = question,
                kind = kind,
                text = o.string("text").orEmpty(),
                yes = o.string("yes")?.takeIf { it.isNotEmpty() } ?: "Yes",
                no = o.string("no")?.takeIf { it.isNotEmpty() } ?: "No",
                options = options,
                other = o.bool("other") ?: false
            )
        }
    }
}

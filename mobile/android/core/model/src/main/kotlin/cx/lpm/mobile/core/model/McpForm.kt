package cx.lpm.mobile.core.model

import kotlin.math.abs
import kotlinx.serialization.json.JsonObject

/**
 * An MCP server's request for input as Claude Code draws it: its message, a field per
 * thing it asks with one highlighted, and Accept and Decline — or no fields, or a link it
 * asks to open (PROTOCOL.md, An MCP server's form). iOS `McpForm`.
 */
data class McpForm(
    val server: String,
    val message: String,
    val fields: List<McpFormField>,
    /** Fields scrolled out of sight above and below the ones shown. */
    val above: Int = 0,
    val below: Int = 0,
    /** The link the server asks to open, in place of fields. */
    val url: List<String>? = null
) {
    val current: McpFormField? get() = fields.firstOrNull { it.current }

    companion object {
        fun parse(o: JsonObject?): McpForm? {
            val server = o?.string("server") ?: return null
            return McpForm(
                server = server,
                message = o.string("message").orEmpty(),
                fields = o.objects("fields").orEmpty().map(McpFormField::parse),
                above = o.int("above") ?: 0,
                below = o.int("below") ?: 0,
                url = o.strings("url")
            )
        }
    }
}

data class McpFormField(
    val label: String,
    val required: Boolean = false,
    /** What it holds, "" while it holds nothing. */
    val value: String = "",
    val current: Boolean = false,
    /** How the highlighted field takes an answer; null on the others. */
    val kind: Kind? = null,
    /** An open list's choices, any number of them picked when [many]. */
    val choices: List<McpFormChoice>? = null,
    val many: Boolean = false,
    val description: String? = null,
    val error: String? = null,
    /** Choices scrolled out of sight above and below the ones shown. */
    val choicesAbove: Int = 0,
    val choicesBelow: Int = 0,
    /** The Mac's screen has room for the start of [value] only, and "…" after it. */
    val cut: Boolean = false
) {
    enum class Kind { Text, List, Toggle }

    /** What its text field starts out with: one cut short is only ever written again. */
    val written: String get() = if (cut) "" else value

    companion object {
        fun parse(o: JsonObject): McpFormField = McpFormField(
            label = o.string("label").orEmpty(),
            required = o.bool("required") ?: false,
            value = o.string("value").orEmpty(),
            current = o.bool("current") ?: false,
            kind = when (o.string("kind")) {
                "text" -> Kind.Text
                "list" -> Kind.List
                "toggle" -> Kind.Toggle
                else -> null
            },
            choices = o.objects("choices")?.map {
                McpFormChoice(it.string("label").orEmpty(), it.bool("picked") ?: false)
            },
            many = o.bool("many") ?: false,
            description = o.string("description"),
            error = o.string("error"),
            choicesAbove = o.int("choicesAbove") ?: 0,
            choicesBelow = o.int("choicesBelow") ?: 0,
            cut = o.bool("cut") ?: false
        )
    }
}

data class McpFormChoice(val label: String, val picked: Boolean)

/**
 * What the form's controls do, as its keys would: go to a field, write a text field's
 * words, open or close a list, turn it by a page, pick in it, say yes or no, clear, send,
 * or turn it down.
 * Sent as `answerAgent`'s `mcpForm`.
 */
sealed interface McpFormAction {
    val kind: String

    data class Field(val to: Int) : McpFormAction {
        override val kind: String get() = "field"
    }

    data class Text(val text: String) : McpFormAction {
        override val kind: String get() = "text"
    }

    data object Open : McpFormAction {
        override val kind: String get() = "open"
    }

    data object Close : McpFormAction {
        override val kind: String get() = "close"
    }

    data class Choose(val to: Int) : McpFormAction {
        override val kind: String get() = "choose"
    }

    data class More(val by: Int) : McpFormAction {
        override val kind: String get() = "more"
    }

    data class Toggle(val yes: Boolean) : McpFormAction {
        override val kind: String get() = "toggle"
    }

    data object Unset : McpFormAction {
        override val kind: String get() = "unset"
    }

    data object Accept : McpFormAction {
        override val kind: String get() = "accept"
    }

    data object Decline : McpFormAction {
        override val kind: String get() = "decline"
    }

    /** Sends the form or turns it down: the question ends. */
    val ends: Boolean get() = this == Accept || this == Decline

    /** How many keys it types into [form], one write each, about. */
    fun keys(form: McpForm): Int = when (this) {
        is Text -> (form.current?.value?.length ?: 0) + 1

        Accept, Decline -> form.fields.size + form.below + 2

        is Field -> {
            val at = form.fields.indexOfFirst { it.current }.takeIf { it >= 0 } ?: form.fields.size
            abs(to - at) + 2
        }

        else -> 3
    }
}

package cx.lpm.mobile.core.model

import java.util.Locale
import kotlinx.serialization.json.JsonObject

/**
 * What a tool call was given or what came back, under its opened line. One too long to send
 * whole counts the characters left out before its text, [earlier], or after it, [later].
 */
data class ConversationPart(
    val label: String,
    val style: Style,
    val text: String,
    val earlier: Int = 0,
    val later: Int = 0
) {
    enum class Style { Code, Diff, Markdown }

    val cut: Boolean get() = earlier > 0 || later > 0

    /** "28,900 earlier characters aren't shown"; null for a part that's whole. */
    val missing: String?
        get() {
            val count = if (earlier > 0) earlier else later
            if (count <= 0) return null
            val which = if (earlier > 0) "earlier" else "more"
            val are = if (count == 1) "character isn't" else "characters aren't"
            return "${String.format(Locale.US, "%,d", count)} $which $are shown"
        }

    companion object {
        private val cutStart = Regex("^…\\n?")
        private val cutEnd = Regex("\\n?…$")

        /** Its text comes without the mark where it's cut, which [missing] says instead. */
        fun parse(o: JsonObject): ConversationPart {
            val text = o.string("text").orEmpty()
            val earlier = maxOf(0, o.int("earlier") ?: 0)
            val later = maxOf(0, o.int("later") ?: 0)
            return ConversationPart(
                label = o.string("label").orEmpty(),
                style = when (o.string("style")) {
                    "diff" -> Style.Diff
                    "markdown" -> Style.Markdown
                    else -> Style.Code
                },
                text = when {
                    earlier > 0 -> text.replaceFirst(cutStart, "")
                    later > 0 -> text.replaceFirst(cutEnd, "")
                    else -> text
                },
                earlier = earlier,
                later = later
            )
        }
    }
}

/** A subagent started to work on its own reports after its call is over. */
fun List<ConversationPart>.reporting(report: String): List<ConversationPart> =
    if (report.isEmpty() || any { it.label == "Output" }) {
        this
    } else {
        this + ConversationPart("Report", ConversationPart.Style.Markdown, report)
    }

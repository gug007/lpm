package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * What the Mac said to a question asked through Talk ("what's running?"): a sentence,
 * the details under it, and the words to read aloud when the question was spoken.
 */
data class TalkAnswer(
    val title: String,
    val lines: List<String> = emptyList(),
    val say: String = ""
) {
    companion object {
        fun parse(o: JsonObject): TalkAnswer? {
            val title = o.string("title") ?: return null
            return TalkAnswer(
                title = title,
                lines = o.strings("lines").orEmpty(),
                say =
                    o.string("say") ?: title
            )
        }
    }
}

/** What the phone has open, which "here", "this project" and "this agent" mean. */
data class TalkFocus(val project: String = "", val tab: String = "")

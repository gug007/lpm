package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * What of the last 30 days' mail would have started an automation (`mailPreview` in
 * PROTOCOL.md). [emails] are the newest few, newest first; [unchecked] names the accounts
 * that couldn't be searched.
 */
data class AutomationMail(
    val count: Int,
    val emails: List<Email> = emptyList(),
    val unchecked: List<String> = emptyList()
) {
    /** [at] is when it came, unix milliseconds. */
    data class Email(val from: String, val subject: String, val at: Long)

    companion object {
        fun parse(o: JsonObject?): AutomationMail? = o?.int("count")?.let { count ->
            AutomationMail(
                count = count,
                emails = o.objects("emails").orEmpty().map {
                    Email(
                        from = it.string("from").orEmpty(),
                        subject = it.string("subject").orEmpty(),
                        at = it.long("at") ?: 0
                    )
                },
                unchecked = o.strings("unchecked").orEmpty()
            )
        }
    }
}

/** An automation's answer, while it's asked for and after. */
sealed interface AutomationMailAnswer {
    data object Checking : AutomationMailAnswer

    data class Found(val mail: AutomationMail) : AutomationMailAnswer

    data class Failed(val reason: String) : AutomationMailAnswer
}

package cx.lpm.mobile.core.model

private class ChangedField(val words: String, val changed: (TalkPlan, TalkPlan) -> Boolean)

/** Text that reads differently once the space around it is gone. */
private fun differs(a: String, b: String): Boolean =
    a.trimmingWhitespace() != b.trimmingWhitespace()

private val changedFields = listOf(
    ChangedField("the project") { a, b -> a.project != b.project },
    ChangedField("where it runs") { a, b -> a.place != b.place },
    ChangedField("the name") { a, b -> differs(a.label, b.label) },
    ChangedField("the agent") { a, b -> a.agent != b.agent || a.tab != b.tab },
    ChangedField("the model") { a, b -> a.model != b.model || a.effort != b.effort },
    ChangedField("when") { a, b -> a.whenRun != b.whenRun || a.at != b.at || a.repeat != b.repeat },
    ChangedField("the steps") { a, b -> a.steps != b.steps },
    ChangedField("the prompt") { a, b -> differs(a.prompt, b.prompt) }
)

/** "a", "a and b", "a, b and c". */
private fun listed(words: List<String>): String {
    val last = words.last()
    return if (words.size == 1) last else "${words.dropLast(1).joinToString(", ")} and $last"
}

/** What a change said to a plan did to it, for the plan's subtitle (desktop `talk/change.ts`). */
fun talkChangeSummary(before: TalkPlan, after: TalkPlan): String {
    if (before.kind != after.kind) {
        return if (after.kind == TalkKind.Parts) "Added to the plan" else "Changed the kind of plan"
    }
    val parts = before.kind == TalkKind.Parts
    if (parts && before.parts.size != after.parts.size) {
        val more = after.parts.size > before.parts.size
        return if (more) "Added to the plan" else "Took part of the plan out"
    }
    val pairs = if (parts) before.parts.zip(after.parts) else listOf(before to after)
    val words = changedFields.filter { field ->
        pairs.any { (a, b) -> a.kind != b.kind || field.changed(a, b) }
    }.map { it.words }
    return if (words.isEmpty()) "Nothing changed" else "Changed ${listed(words)}"
}

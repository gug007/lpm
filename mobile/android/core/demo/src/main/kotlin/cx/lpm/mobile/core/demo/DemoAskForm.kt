package cx.lpm.mobile.core.demo

import kotlin.math.sign

/**
 * The form of questions Claude asks in Demo Mode once told to update the cart badge, as
 * Claude Code draws AskUserQuestion: a tab per question, the first with a preview of each
 * answer and a note, then a review of the answers before Submit (PROTOCOL.md, A question
 * form; iOS DemoAskForm).
 */
internal data class DemoAskForm(
    /** The tab on screen: a question's index, or the review's after them. */
    val tab: Int = 0,
    /** Each question's answer: its option's index. */
    val answers: List<Int?> = List(questions.size) { null },
    /** The option each tab highlights. */
    val highlight: List<Int> = List(questions.size + 1) { 0 },
    /** The note to the first question's answer. */
    val note: String = ""
) {
    class Question(
        val tab: String,
        val text: String,
        val options: List<Pair<String, String>>,
        /** Each option's preview, for a question that draws one. */
        val previews: List<List<String>>? = null
    )

    sealed interface Outcome {
        data object Moved : Outcome
        data object Submitted : Outcome
        data object Cancelled : Outcome
        data class Refused(val why: String) : Outcome
    }

    private val reviewing: Boolean get() = tab == questions.size

    val dialog: DemoDialog
        get() {
            val done = answers.joinToString("") { if (it == null) "0" else "1" }
            val tabs = questions.mapIndexed { i, q ->
                DemoDialogTab(q.tab, done = answers[i] != null, current = i == tab)
            } + DemoDialogTab("Submit", done = true, current = reviewing)
            val id = "demo-badge-form-$tab-$done"
            if (reviewing) {
                val details = questions.indices.mapNotNull { q ->
                    answers[q]?.let { "${questions[q].text} → ${questions[q].options[it].first}" }
                }
                val options = listOf("Submit answers", "Cancel").mapIndexed { i, label ->
                    DemoDialogOption(
                        "${i + 1}",
                        label,
                        "",
                        typed = false,
                        selected = highlight[tab] == i
                    )
                }
                return DemoDialog(id, "Review your answers", details, options, tabs)
            }
            val question = questions[tab]
            val options = question.options.mapIndexed { i, (label, description) ->
                DemoDialogOption(
                    "${i + 1}",
                    label,
                    description,
                    typed = false,
                    chosen = answers[tab] == i,
                    selected = highlight[tab] == i
                )
            }
            return DemoDialog(
                id = id,
                question = question.text,
                details = emptyList(),
                options = options,
                tabs = tabs,
                preview = question.previews?.get(highlight[tab]),
                note = note.takeIf { question.previews != null }
            )
        }

    /** What Claude says once the answers are in. */
    val summary: String
        get() {
            val picked = questions.indices.map { q ->
                answers[q]?.let { questions[q].options[it].first } ?: "no preference"
            }
            val noted = if (note.isEmpty()) "" else " I'll keep your note in mind: $note."
            val motion =
                if (picked[2] == "Subtle pulse") "with a short pulse" else "changing in place"
            return "Updating the cart badge: **${picked[0]}**, in the **${picked[1]}**, " +
                "$motion as the step moves on.$noted"
        }

    /**
     * Picks option [key] of the tab on screen: answers its question and moves to the next
     * tab, or on the review submits or cancels.
     */
    fun pick(key: String): Pair<DemoAskForm, Outcome> {
        val index = key.toIntOrNull()?.minus(1)
        if (index == null || index !in dialog.options.indices) {
            return this to Outcome.Refused("That choice isn't one the question offers.")
        }
        if (reviewing) return this to if (index == 0) Outcome.Submitted else Outcome.Cancelled
        return copy(
            tab = tab + 1,
            answers = answers.with(tab, index),
            highlight = highlight.with(tab, index)
        ) to Outcome.Moved
    }

    /** Does a `form` action, as Claude Code does its key. */
    fun act(form: Dict): Pair<DemoAskForm, Outcome> {
        val by = (form.int("by") ?: 0).sign
        return when (form.string("kind")) {
            "tab" -> {
                val to = form.int("to")
                if (to == null || to !in 0..questions.size) {
                    this to Outcome.Refused("That question isn't one the form has.")
                } else {
                    copy(tab = to) to Outcome.Moved
                }
            }

            "step" -> copy(tab = (tab + by).coerceIn(0, questions.size)) to Outcome.Moved

            "move" -> {
                val moved = (highlight[tab] + by).coerceIn(0, dialog.options.lastIndex)
                copy(highlight = highlight.with(tab, moved)) to Outcome.Moved
            }

            "note" -> {
                if (dialog.note == null) return this to Outcome.Moved
                copy(note = oneLine(form.string("text").orEmpty())) to Outcome.Moved
            }

            "cancel" -> this to Outcome.Cancelled

            else -> this to Outcome.Moved
        }
    }

    companion object {
        val questions = listOf(
            Question(
                "Badge",
                "How should the cart badge show the checkout step?",
                listOf(
                    "Item count" to "The number of items, as it does now",
                    "Step dots" to "A dot for each step, filled as you go",
                    "Step name" to "The step you're on, by name"
                ),
                listOf(
                    badge(" Cart       (3) ", "3 items · \$84.00"),
                    badge(" Cart   ● ● ○   ", "Step 2 of 3: Payment"),
                    badge(" Cart · Payment ", "Shipping done, payment next")
                )
            ),
            Question(
                "Placement",
                "Where should the badge sit on small screens?",
                listOf(
                    "Header" to "Beside the cart icon, top right",
                    "Bottom bar" to "On the tab bar's cart button"
                )
            ),
            Question(
                "Motion",
                "Should the badge animate when the step changes?",
                listOf(
                    "Subtle pulse" to "One short pulse as the step changes",
                    "No animation" to "The badge changes in place"
                )
            )
        )

        private const val TEXT_LIMIT = 1000

        /** Text as the Mac types it into a box: newlines read as spaces, trimmed, capped. */
        fun oneLine(text: String): String = text.split(newlines).joinToString(" ")
            .trim { it == '\t' || it.isSpaceSeparator() }
            .take(TEXT_LIMIT)

        // Foundation's CharacterSet.newlines.
        private val newlines = Regex("[\\n\\u000B\\u000C\\r\\u0085\\u2028\\u2029]")

        private fun badge(inside: String, caption: String): List<String> {
            val rule = "─".repeat(inside.length)
            return listOf("┌$rule┐", "│$inside│", "└$rule┘", "", caption)
        }

        private fun Char.isSpaceSeparator(): Boolean =
            Character.getType(this) == Character.SPACE_SEPARATOR.toInt()

        private fun <T> List<T>.with(index: Int, value: T): List<T> =
            toMutableList().also { it[index] = value }
    }
}

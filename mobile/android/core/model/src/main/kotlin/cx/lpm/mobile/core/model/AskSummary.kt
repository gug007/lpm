package cx.lpm.mobile.core.model

/**
 * What a question on an agent's screen is about, told as its chat's card does, from the
 * screen alone (the desktop's askSummary.ts).
 */
data class AskSummary(
    /** What the agent wants, in the chat card's words, or else what it asks. */
    val title: String,
    /** The file it's about. */
    val path: String? = null,
    /** The file isn't there yet, to open. */
    val isNew: Boolean = false,
    /** The lines an edit adds and removes. */
    val counts: Pair<Int, Int>? = null,
    /** What a command is for, under the title. */
    val purpose: String? = null,
    /** What it's about: a command, an edit's lines, or else the screen's words. */
    val command: String? = null,
    val code: AgentDialogCode? = null,
    val words: String? = null,
    /** What the agent says about it, under it. */
    val remarks: List<String> = emptyList()
) {
    companion object {
        // The questions that only ask for a yes, so a title saying what for takes nothing away.
        private val generic = Regex(
            "(?:Do you want to proceed|Would you like to run the following command)\\?"
        )

        fun of(agent: String, dialog: AgentDialog): AskSummary {
            val all = dialog.details + dialog.more
            val cut = cutRemarks(all, dialog.remarks)
            val lines = cut ?: all
            val remarks = if (cut == null) emptyList() else dialog.remarks
            val asks = AgentDialogCode.fileAsked(dialog.question)
            val isNew = asks == AgentDialogCode.FileAsk.Create

            AgentDialogCode.read(lines, dialog.question)?.let { code ->
                val edits = asks == null || asks == AgentDialogCode.FileAsk.Edit
                val verb = if (edits && !code.whole) "edit" else "write"
                return AskSummary(
                    title = "$agent wants to $verb ${code.path.substringAfterLast('/')}",
                    path = code.path,
                    isNew = isNew,
                    counts = if (code.whole) {
                        null
                    } else {
                        code.rows.count { it.isCode(ConversationDiffRow.Change.Add) } to
                            code.rows.count { it.isCode(ConversationDiffRow.Change.Del) }
                    },
                    code = code,
                    remarks = code.after + remarks
                )
            }

            val asked = dialog.copy(details = lines, more = emptyList())
            val what = asked.about.what
            if (what.isNotEmpty() &&
                (shellTitle.matches(lines.first()) || what.first().startsWith("$ "))
            ) {
                return AskSummary(
                    title = if (generic.matches(dialog.question)) {
                        "$agent wants to run a command"
                    } else {
                        dialog.question
                    },
                    purpose = asked.commandPurpose,
                    command = what.joinToString("\n").removePrefix("$ "),
                    remarks = remarks
                )
            }
            return AskSummary(
                title = dialog.question,
                isNew = isNew,
                words = lines.joinToString("\n").ifEmpty { null },
                remarks = remarks
            )
        }

        /**
         * [lines] without the [remarks] they end in, which the screen may have wrapped
         * elsewhere; null when they don't end in them.
         */
        private fun cutRemarks(lines: List<String>, remarks: List<String>): List<String>? {
            val said = ConversationAsk.squeeze(remarks.joinToString(""))
            if (said.isEmpty()) return null
            for (i in lines.indices.reversed()) {
                val tail = ConversationAsk.squeeze(lines.drop(i).joinToString(""))
                if (tail == said) return lines.take(i)
                if (tail.length > said.length) return null
            }
            return null
        }
    }
}

/**
 * Its answers explain themselves, or one is written: rows, with a ring on the one Enter
 * would pick (the desktop's listsOptions).
 */
val AgentDialog.listsOptions: Boolean
    get() = preview != null ||
        options.any { it.description.isNotEmpty() || it.input || it.chat }

/** The card fills it with its amber: the one Enter would pick, among plain answers. */
fun AgentDialogOption.fills(listed: Boolean): Boolean = !listed && !boxed && selected

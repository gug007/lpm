package cx.lpm.mobile.core.model

/**
 * A finished reply that ends on a question to the reader, and the answers it offers
 * when they can be told from its words: yes or no, or the two ways it names ("Should I
 * push it now, or wait for review?"), also when it offers with the bare verb ("Push
 * it?"). iOS `ClosingQuestion`, the desktop's src/conversation/closingQuestion.ts. [options] holds two answers to send as they
 * are, or none when the reader has to write one.
 */
data class ClosingQuestion(val question: String, val options: List<String>) {
    /**
     * The question in fewer words, where the reply already asks it whole: what the agent
     * offers to do, "Push it?" for "Should I push it?".
     */
    val short: String
        get() = question.replaceFirst(offer, "").replaceFirstChar { it.uppercase() }

    companion object {
        private val offer = Regex(
            "^(?:(?:so|ok(?:ay)?|now|then),?\\s+)?(?:do you want me to|would you like me to|" +
                "want me to|should i|shall i|should we|shall we)\\s+(?=\\S{2})",
            RegexOption.IGNORE_CASE
        )
        private val lead = Regex(
            "^(?:(?:so|ok(?:ay)?|now|then),?\\s+)?(?:do you want me to|would you like me to|" +
                "want me to|should i|shall i|should we|shall we|do you want to|would you like to|" +
                "do you want|would you like|do you prefer|would you prefer|prefer|i can|we can)\\s+",
            RegexOption.IGNORE_CASE
        )
        private val yesNo = Regex(
            "^(?:(?:so|ok(?:ay)?|now|then),?\\s+)?(?:should|shall|do|does|did|can|could|would|" +
                "will|is|are|was|were|want|may|have|has|ready|ok(?:ay)?)\\b",
            RegexOption.IGNORE_CASE
        )
        private val wh =
            Regex("\\b(?:which|what|how|where|when|who|whom|whose|why)\\b", RegexOption.IGNORE_CASE)
        private val notBlock = Regex("^(?:[-*+]\\s|[>#|]|\\d+[.)]\\s|```)")
        private val listLine = Regex("^\\s*(?:[-*+]|\\d+[.)])\\s", RegexOption.MULTILINE)

        // What an agent offers to do. Verbs that ask the reader for something (send, tell,
        // pick, name) are left out: yes or no wouldn't answer them.
        private const val VERBS =
            "add|apply|archive|build|bump|check|clean|close|commit|continue|convert|copy|" +
                "create|delete|deploy|disable|draft|drop|enable|expand|extend|extract|finish|" +
                "fit|fix|generate|go|implement|include|install|investigate|keep|leave|make|" +
                "merge|migrate|move|open|patch|proceed|publish|push|rebase|refactor|remove|" +
                "rename|replace|reset|restart|restore|retry|revert|rewrite|roll|run|save|" +
                "score|ship|simplify|skip|split|squash|start|stash|stop|swap|switch|tackle|" +
                "test|tidy|trim|try|turn|undo|update|upgrade|use|verify|wait|wire|write"
        private val offersTo = Regex(
            "^(?:(?:so|ok(?:ay)?|now|then|also),?\\s+)?(?=(?:re-?)?(?:$VERBS)\\b)",
            RegexOption.IGNORE_CASE
        )

        // Asks the reader for something said or sent, which yes or no wouldn't answer.
        private val asks = Regex(
            "^(?:(?:so|ok(?:ay)?|now|then),?\\s+)?(?:can|could|would|will)\\s+you\\s+" +
                "(?:please\\s+)?(?:tell|share|paste|send|give|show|provide|describe|explain|" +
                "clarify|specify|name|pick|choose|list|say|point|upload|attach|let me know)\\b",
            RegexOption.IGNORE_CASE
        )

        // A second question rather than the second way: "or is it fine as it is?".
        private val asksAgain = Regex(
            "^(?:which|what|how|where|when|who|whom|whose|why|is|are|was|were|does|did|can|" +
                "could|would|will|should|shall|do\\s+(?:i|you|we|they))\\b",
            RegexOption.IGNORE_CASE
        )
        private val sentenceEnd = Regex(
            "(?<=[.!?])(?<!\\b(?:e\\.g|i\\.e|vs)\\.)\\s+(?=\\S)",
            RegexOption.IGNORE_CASE
        )
        private const val MAX_WORDS = 7
        private const val MAX_CHARS = 400

        /** Null for a reply that doesn't end on a question. */
        fun of(text: String): ClosingQuestion? {
            val trimmed = text.trim()
            if (!trimmed.trim('*', '`', ')').endsWith("?")) return null
            val blocks = trimmed.split(Regex("\\n\\s*\\n"))
            val last = blocks.last().trim()
            if (last.isEmpty() || last.length > MAX_CHARS ||
                notBlock.containsMatchIn(last)
            ) {
                return null
            }
            val words = plain(last)
            if (!words.endsWith("?")) return null
            val question = words.split(sentenceEnd).last()
            val afterList = blocks.size > 1 && listLine.containsMatchIn(blocks[blocks.size - 2])
            return ClosingQuestion(question, if (afterList) emptyList() else optionsOf(question))
        }

        private fun optionsOf(question: String): List<String> {
            val body = question.dropLast(1).trim()
            val ors = body.split(Regex(",?\\s+or\\s+", RegexOption.IGNORE_CASE)).map { it.trim() }
            if (ors.size != 2) return if (ors.size == 1) yesOrNo(body) else emptyList()
            val (first, last) = ors
            if (last.equals("not", ignoreCase = true)) return yesOrNo(first)
            val second = last.replaceFirst(offer, "")
            val a = (lead.find(first) ?: offersTo.find(first))
                ?.let { first.substring(it.range.last + 1) }.orEmpty()
            val picks = a.isNotEmpty() && fits(a) && fits(second) &&
                !wh.containsMatchIn(a) && !asksAgain.containsMatchIn(second)
            return if (picks) listOf(capital(a), capital(second)) else emptyList()
        }

        private fun yesOrNo(body: String): List<String> {
            val takesIt = yesNo.containsMatchIn(body) || offersTo.containsMatchIn(body)
            val asksForWords = asks.containsMatchIn(body) || wh.containsMatchIn(body)
            return if (takesIt && !asksForWords) listOf("Yes", "No") else emptyList()
        }

        private fun fits(part: String) = part.isNotEmpty() && ',' !in part &&
            part.count { it == '(' } == part.count { it == ')' } &&
            part.split(Regex("\\s+")).size <= MAX_WORDS

        private fun capital(part: String) =
            part.take(1).uppercase() + part.drop(1).trimEnd('.', ',', ';', ':')

        /** The words as read: no emphasis marks or code ticks, links as their text. */
        private fun plain(markdown: String) = markdown
            .replace(Regex("!?\\[([^\\]]*)\\]\\([^)]*\\)"), "$1")
            .replace(Regex("(\\*\\*|\\*|`)(?=\\S)([\\s\\S]*?\\S)\\1"), "$2")
            .replace(Regex("\\s+"), " ")
            .trim()
    }
}

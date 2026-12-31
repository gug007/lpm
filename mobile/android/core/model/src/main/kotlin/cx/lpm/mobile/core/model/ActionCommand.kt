package cx.lpm.mobile.core.model

/**
 * An action's command with its answers filled in, as the Mac's `cmd_inputs.rs` fills
 * them: each one quoted for the spot its `{{key}}` sits in, so it stays one piece of
 * data. Only for showing; the Mac fills in the one it runs (iOS `ActionCommand`).
 */
object ActionCommand {
    private enum class Spot { Bare, Double, Single, Group }

    private const val DOTS = "••••••"
    private const val RAW = "|raw"
    private val SAFE = Regex("[A-Za-z0-9_@%+=:,./-]+")

    // Characters no answer has, around each one as the command is put together.
    private const val OPEN = '\uE000'
    private const val NAMED = '\uE001'
    private const val CLOSE = '\uE002'
    private val MARKS = Regex("[$OPEN$NAMED$CLOSE]")
    private val ANSWER = Regex("$OPEN(\\d+)$NAMED([^$CLOSE]*)$CLOSE")
    private val TOKEN = Regex("\\{\\{([^}]*?)\\}\\}")

    /** The command a run is about to use, its secret answers as dots. */
    fun shown(action: Action, values: Map<String, String>): String {
        // A mark needs no quoting, so the dots don't end up in quotes of their own.
        val marks = action.inputs
            .filter { it.isSecret && !values[it.key].isNullOrEmpty() }
            .mapIndexed { i, input -> input.key to "__lpm_secret_${i}__" }
        return marks
            .fold(filled(action.cmd, values + marks)) { cmd, (_, mark) -> cmd.replace(mark, DOTS) }
            .trimmingWhitespace()
    }

    enum class From { Command, Answer, Question }

    /**
     * A piece of the command a form shows: an answer, the name of a question that has
     * none yet, or the command's own text.
     */
    data class Part(val text: String, val from: From)

    /** The command a run would use with these answers, its secret ones as dots. */
    fun parts(action: Action, values: Map<String, String>): List<Part> {
        val inputs = action.inputs
        val given = inputs.associate { it.key to values[it.key].orEmpty().replace(MARKS, "") }
        val marked = filled(action.cmd.trimmingWhitespace(), given) { text, key ->
            val at = inputs.indexOfFirst { it.key == key }
            val shown = when {
                given[key].isNullOrEmpty() -> inputs[at].label.ifEmpty { key }
                inputs[at].isSecret -> DOTS
                else -> text
            }
            "$OPEN$at$NAMED$shown$CLOSE"
        }
        val parts = mutableListOf<Part>()
        var end = 0
        ANSWER.findAll(marked).forEach { found ->
            if (found.range.first > end) {
                parts += Part(marked.substring(end, found.range.first), From.Command)
            }
            val (at, text) = found.destructured
            val answered = !given[inputs[at.toInt()].key].isNullOrEmpty()
            parts += Part(text, if (answered) From.Answer else From.Question)
            end = found.range.last + 1
        }
        if (end < marked.length) parts += Part(marked.substring(end), From.Command)
        return parts
    }

    /** [shown] may change how an answer reads in its spot, for a command that's only shown. */
    fun filled(
        cmd: String,
        values: Map<String, String>,
        shown: (text: String, key: String) -> String = { text, _ -> text }
    ): String {
        val out = StringBuilder()
        val stack = ArrayDeque<Spot>()
        var i = 0
        while (i < cmd.length) {
            val spot = stack.lastOrNull() ?: Spot.Bare
            val token = if (cmd.startsWith("{{", i)) TOKEN.matchAt(cmd, i) else null
            val answer = token?.let { answer(it.groupValues[1], values, spot, shown) }
            val tickEnd = if (cmd[i] == '`' && spot != Spot.Single) backtickEnd(cmd, i) else -1
            i += when {
                answer != null -> {
                    out.append(answer)
                    token.value.length
                }

                tickEnd >= 0 -> {
                    val inDouble = spot == Spot.Double
                    val body = unescaped(cmd.substring(i + 1, tickEnd), inDouble)
                    val inner = escaped(filled(body, values, shown), inDouble)
                    out.append('`').append(inner).append('`')
                    tickEnd + 1 - i
                }

                else -> {
                    val length = step(cmd, i, spot, stack)
                    out.append(cmd, i, i + length)
                    length
                }
            }
        }
        return out.toString()
    }

    private fun answer(
        name: String,
        values: Map<String, String>,
        spot: Spot,
        shown: (text: String, key: String) -> String
    ): String? {
        val raw = name.endsWith(RAW)
        val key = name.removeSuffix(RAW)
        val value = values[key] ?: return null
        return shown(if (raw) value else quoted(value, spot), key)
    }

    /** How much of the command to take as it is at [i], minding which quotes it opens or closes. */
    private fun step(cmd: String, i: Int, spot: Spot, stack: ArrayDeque<Spot>): Int {
        val c = cmd[i]
        val closes = (spot == Spot.Single && c == '\'') ||
            (spot == Spot.Double && c == '"') ||
            (spot == Spot.Group && c == ')')
        when {
            closes -> stack.removeLast()

            spot == Spot.Single -> Unit

            c == '\\' -> return minOf(2, cmd.length - i)

            c == '$' && cmd.getOrNull(i + 1) == '(' -> {
                stack.addLast(Spot.Group)
                return 2
            }

            spot == Spot.Double -> Unit

            c == '\'' -> stack.addLast(Spot.Single)

            c == '"' -> stack.addLast(Spot.Double)

            c == '(' -> stack.addLast(Spot.Group)
        }
        return 1
    }

    private fun quoted(value: String, spot: Spot): String {
        if (SAFE.matches(value)) return value
        val inner = value.replace("'", "'\\''")
        return when (spot) {
            Spot.Double -> if (value.isEmpty()) "" else "\"'$inner'\""
            Spot.Single -> inner
            else -> "'$inner'"
        }
    }

    private fun backtickEnd(cmd: String, open: Int): Int {
        var j = open + 1
        while (j < cmd.length) {
            if (cmd[j] == '\\') {
                j++
            } else if (cmd[j] == '`') {
                return j
            }
            j++
        }
        return -1
    }

    private fun special(c: Char, inDouble: Boolean) =
        c == '\\' || c == '`' || c == '$' || (inDouble && c == '"')

    private fun unescaped(body: String, inDouble: Boolean): String = buildString {
        var i = 0
        while (i < body.length) {
            if (body[i] == '\\' && i + 1 < body.length && special(body[i + 1], inDouble)) i++
            append(body[i])
            i++
        }
    }

    private fun escaped(body: String, inDouble: Boolean): String = buildString {
        for (c in body) {
            if (special(c, inDouble)) append('\\')
            append(c)
        }
    }
}

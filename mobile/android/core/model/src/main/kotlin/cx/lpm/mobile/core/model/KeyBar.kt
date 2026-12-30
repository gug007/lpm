package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive

/** The keys the terminal's key bar can show, by the id they're saved under. */
enum class KeyBarKind(val id: String, val sequence: String) {
    Ctrl("ctrl", ""),
    Esc("esc", "\u001b"),
    Tab("tab", "\t"),
    ShiftTab("shiftTab", "\u001b[Z"),
    CtrlC("ctrlC", "\u0003"),
    Return("return", "\r"),
    CtrlReturn("ctrlReturn", KeyChord.SEND_NOW),
    Up("up", "\u001b[A"),
    Down("down", "\u001b[B"),
    Left("left", "\u001b[D"),
    Right("right", "\u001b[C"),
    Command("command", "")
    ;

    val isArrow: Boolean get() = this == Up || this == Down || this == Left || this == Right

    companion object {
        val builtIn: List<KeyBarKind> = entries.filter { it != Command }

        fun of(id: String?): KeyBarKind? = entries.firstOrNull { it.id == id }
    }
}

/**
 * A key the bar shows: one of its own, ctrl that holds for the next key, or a command
 * of the reader's that's typed and run.
 */
data class KeyBarKey(val kind: KeyBarKind, val text: String = "", val label: String = "") {
    val id: String
        get() = if (kind == KeyBarKind.Command) "command\u001f$text\u001f$label" else kind.id

    /** What a command's cap shows: its label, else the command itself, cut short. */
    val commandCap: String
        get() {
            val shown = label.ifEmpty { text }
            return if (shown.length > CAP_LENGTH) shown.take(CAP_LENGTH - 1) + "…" else shown
        }

    companion object {
        private const val CAP_LENGTH = 24

        fun builtIn(kind: KeyBarKind) = KeyBarKey(kind)

        fun command(text: String, label: String = "") = KeyBarKey(KeyBarKind.Command, text, label)
    }
}

/**
 * The key bar as the reader set it up, kept on the phone: its keys in order, and the
 * replies a chat's bar offers. Each is saved only once it differs from the default, so
 * a default changed later reaches everyone who never edited theirs.
 */
object KeyBarPrefs {
    val DefaultKeys: List<KeyBarKey> = listOf(
        KeyBarKind.Esc,
        KeyBarKind.Tab,
        KeyBarKind.ShiftTab,
        KeyBarKind.CtrlC,
        KeyBarKind.Return,
        KeyBarKind.CtrlReturn,
        KeyBarKind.Up,
        KeyBarKind.Down,
        KeyBarKind.Left,
        KeyBarKind.Right
    ).map(KeyBarKey::builtIn)

    val DefaultReplies: List<String> = listOf("Yes", "No", "Continue")

    fun keys(raw: String?): List<KeyBarKey> {
        val saved = parse(raw) ?: return DefaultKeys
        val seen = mutableSetOf<String>()
        return saved.mapNotNull { element ->
            val o = element as? JsonObject ?: return@mapNotNull null
            val kind = KeyBarKind.of(o.string("key")) ?: return@mapNotNull null
            val key = KeyBarKey(kind, o.string("text").orEmpty(), o.string("label").orEmpty())
            key.takeUnless { kind == KeyBarKind.Command && key.text.isEmpty() }
                ?.takeIf { seen.add(it.id) }
        }
    }

    /** What to save for [keys]: null for the default. */
    fun raw(keys: List<KeyBarKey>): String? {
        if (keys == DefaultKeys) return null
        return JsonArray(
            keys.map { key ->
                val fields = sortedMapOf<String, JsonPrimitive>("key" to JsonPrimitive(key.kind.id))
                if (key.kind == KeyBarKind.Command) {
                    fields["text"] = JsonPrimitive(key.text)
                    if (key.label.isNotEmpty()) fields["label"] = JsonPrimitive(key.label)
                }
                JsonObject(fields)
            }
        ).toString()
    }

    fun replies(raw: String?): List<String> {
        val saved = parse(raw) ?: return DefaultReplies
        return saved.mapNotNull {
            (it as? JsonPrimitive)?.contentOrNull?.takeIf(String::isNotEmpty)
        }
    }

    /** What to save for [replies]: null for the default. */
    fun rawReplies(replies: List<String>): String? =
        if (replies == DefaultReplies) null else JsonArray(replies.map(::JsonPrimitive)).toString()

    private fun parse(raw: String?): JsonArray? = raw?.takeIf {
        it.isNotEmpty()
    }?.let { runCatching { Json.parseToJsonElement(it) }.getOrNull() }
        as? JsonArray

    private fun JsonObject.string(name: String): String? =
        (get(name) as? JsonPrimitive)?.jsonPrimitive?.contentOrNull
}

/**
 * What a key sends with Control held: a letter or one of @ [ \ ] ^ _ its control code,
 * space NUL, ? DEL, an arrow its Control form, Return [SEND_NOW] where that's understood;
 * anything else as it is.
 */
object KeyChord {
    /**
     * Control Return as Claude reads it: what waits for its turn to end goes in now. A shell
     * would print it, and other agents have other uses for the key.
     */
    const val SEND_NOW = "\u001b[13;5u"

    private val arrows = setOf("\u001b[A", "\u001b[B", "\u001b[C", "\u001b[D")

    /** Typed text Control can go with: one character, or an arrow. */
    fun takesControl(text: String): Boolean =
        text.codePointCount(0, text.length) == 1 || text in arrows

    fun control(text: String, sendsNow: Boolean = false): String {
        if (text == "\r" && sendsNow) return SEND_NOW
        if (text in arrows) return "\u001b[1;5${text.last()}"
        if (text.codePointCount(0, text.length) != 1) return text
        val code = when (val c = text.codePointAt(0)) {
            in LOWER_A..LOWER_Z -> c - LOWER_OFFSET
            in AT..UNDERSCORE -> c - AT
            SPACE -> 0
            QUESTION -> DEL
            else -> return text
        }
        return String(Character.toChars(code))
    }

    private const val LOWER_A = 0x61
    private const val LOWER_Z = 0x7a
    private const val LOWER_OFFSET = 0x60
    private const val AT = 0x40
    private const val UNDERSCORE = 0x5f
    private const val SPACE = 0x20
    private const val QUESTION = 0x3f
    private const val DEL = 0x7f
}

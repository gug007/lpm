package cx.lpm.mobile.feature.pairing

import cx.lpm.mobile.core.data.link.AddressKind
import cx.lpm.mobile.core.model.DEFAULT_MAC_PORT
import cx.lpm.mobile.core.model.pastedText

/**
 * Typed pairing (iOS `ManualPairing`): the code and address lpm shows as
 * "0D8B-B028 · 192.168.1.40:8765". The whole line fits in either field: [sorted] puts
 * each detail where it belongs, as the desktop's manualDetails.ts does.
 */
data class EnterCodeForm(
    val code: String = "",
    val host: String = "",
    val port: String = DEFAULT_MAC_PORT.toString()
) {
    /** What the address hint says, so a home address isn't mistaken for one that works away. */
    enum class Hint { Tailscale, Home }

    /**
     * Each detail in its own field, however they were typed. A port that can't be one
     * stays in the address, for [badPort] to point at.
     */
    val sorted: EnterCodeForm
        get() {
            val shown = CODE_IN_FRONT.matchEntire(host.trim())
                ?: CODE_IN_FRONT.matchEntire(code.trim())
            val text = (shown?.groupValues?.get(2) ?: host).trim()
            val own = (shown?.groupValues?.get(1) ?: code).trim()
            val (address, inline) = hostAndPort(text) ?: (text to "")
            if (inline.isNotEmpty() && !isPort(inline)) {
                return EnterCodeForm(own, text, port.trim())
            }
            return EnterCodeForm(own, address, inline.ifEmpty { port.trim() })
        }

    /** What was given as a port and can't be one; null when the details can be tried. */
    val badPort: String?
        get() = sorted.run {
            hostAndPort(host)?.second?.ifEmpty { null }
                ?: port.takeIf { it.isNotEmpty() && !isPort(it) }
        }

    val target: Pair<String, Int>
        get() = sorted.let { it.host to (it.port.toIntOrNull() ?: DEFAULT_MAC_PORT) }

    /** The code without spaces, in capitals: "ab12 cd34" pairs as "AB12CD34". */
    val cleanCode: String get() = sorted.code.filterNot(Char::isWhitespace).uppercase()

    val canPair: Boolean
        get() = cleanCode.isNotEmpty() && target.first.isNotEmpty() && badPort == null

    val hint: Hint?
        get() {
            val h = target.first
            if (h.isEmpty()) return null
            return when (AddressKind.of(h)) {
                AddressKind.Tailscale -> Hint.Tailscale
                AddressKind.Home, AddressKind.LocalName -> Hint.Home
                else -> null
            }
        }

    /** What's pasted is sorted right away, what's typed once the field is left. */
    fun editingCode(value: String): EnterCodeForm =
        copy(code = value).let { if (pastedText(code, value) != null) it.sorted else it }

    fun editingHost(value: String): EnterCodeForm =
        copy(host = value).let { if (pastedText(host, value) != null) it.sorted else it }

    private companion object {
        val CODE_IN_FRONT = Regex(
            """(?:.*:\s+)?([0-9a-z]{4}-[0-9a-z]{4})(?:\s*[·•|,;]\s*|\s+)(\S.*)""",
            RegexOption.IGNORE_CASE
        )

        // One colon only: an IPv6 address has more, and none of its parts is a port.
        val HOST_PORT = Regex("""([^\s:\[\]]+)\s*:\s*([^\s:/]*)""")
        val BRACKETED = Regex("""\[([^\s\[\]]+)\]\s*(?::\s*([^\s:/]*))?""")

        fun hostAndPort(text: String): Pair<String, String>? {
            val match = HOST_PORT.matchEntire(text) ?: BRACKETED.matchEntire(text) ?: return null
            return match.groupValues[1] to match.groupValues[2]
        }

        fun isPort(text: String): Boolean = text.length <= 5 &&
            text.all { it in '0'..'9' } && (text.toIntOrNull() ?: 0) in 1..65_535
    }
}

package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * What is wrong with another computer in the projects list, in the desktop sidebar's few
 * words, and the one step most likely to bring it back (PROTOCOL.md, `trouble`).
 * [isProblem] is not working, rather than on its way or merely slow.
 */
data class MachineTrouble(val text: String, val isProblem: Boolean = true, val step: Step? = null) {
    enum class Step(val rawValue: String) {
        Wake("wake"),
        Reconnect("reconnect"),

        /** Only pairing again helps. */
        PairAgain("pairAgain"),

        /** Only its settings on the Mac help. */
        Settings("settings")
    }

    companion object {
        val Connecting = MachineTrouble("Connecting…", isProblem = false)
        val Waking = MachineTrouble("Waking it…", isProblem = false)
        val DidntWake = MachineTrouble("Didn't wake", step = Step.Wake)

        fun parse(o: JsonObject): MachineTrouble? {
            val text = o.string("text")?.ifEmpty { null } ?: return null
            return MachineTrouble(
                text = text,
                isProblem = o.string("tone") == "error",
                step = Step.entries.firstOrNull { it.rawValue == o.string("step") }
            )
        }
    }
}

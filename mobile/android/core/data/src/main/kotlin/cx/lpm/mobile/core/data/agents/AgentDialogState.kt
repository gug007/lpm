package cx.lpm.mobile.core.data.agents

import cx.lpm.mobile.core.model.AgentAskTicks
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.HapticCue

/** The dialogs waiting agents show, and the picks made from them, by terminal id. */
data class AgentDialogState(
    /** What each terminal's waiting report shows. */
    val reads: Map<String, AgentDialogRead> = emptyMap(),
    /** The option on its way to the Mac. */
    val picking: Map<String, String> = emptyMap(),
    /** The boxes ticked and still on their way to the Mac. */
    val ticks: Map<String, AgentAskTicks> = emptyMap(),
    /** Terminals whose form has an action on its way, until the Mac's screen is read again. */
    val acting: Set<String> = emptySet(),
    /** Why the last pick didn't land. */
    val errors: Map<String, String> = emptyMap(),
    /** The dialog a pick that reached the Mac answered, until the agent moves on. */
    val answered: Map<String, String> = emptyMap(),
    /** The last answer written in a box that the Mac took, by its request id: its field closes. */
    val written: Map<String, String> = emptyMap(),
    /** A warning to feel each time the Mac turns a pick down. */
    val feedback: HapticCue? = null
) {
    /** The dialog to show for a waiting agent's row, once the Mac has read one. */
    fun read(terminal: String, key: String): AgentDialogRead? =
        reads[terminal]?.takeIf { it.key == key && it.dialog != null }

    /** How the screen ends while the agent waits on something the Mac can't read as a choice. */
    fun screen(terminal: String, key: String): List<String> =
        reads[terminal]?.takeIf { it.key == key && it.dialog == null }?.screen.orEmpty()

    /** Whether a pick of this dialog went through and the agent hasn't moved on yet. */
    fun isAnswered(read: AgentDialogRead): Boolean {
        val id = read.dialog?.id ?: return false
        return answered[read.terminalId] == id
    }
}

/** What became of an answer written in a dialog's box. */
sealed interface WriteOutcome {
    data object Taken : WriteOutcome

    /** The Mac turned it down, with why. */
    data class Refused(val error: String) : WriteOutcome

    /** The Mac never answered. */
    data class Unreached(val error: String) : WriteOutcome
}

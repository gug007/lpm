package cx.lpm.mobile.core.data.agents

import cx.lpm.mobile.core.model.AgentAskTicks
import cx.lpm.mobile.core.model.AgentDialogOption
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
    val answered: Map<String, AskedDialog> = emptyMap(),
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
        val asked = read.asked ?: return false
        return answered[read.terminalId] == asked
    }

    /** The answer [terminal] waited on failed with [error]: its card can be answered again. */
    internal fun failed(terminal: String, error: String) = copy(
        picking = picking - terminal,
        acting = acting - terminal,
        ticks = ticks - terminal,
        errors = errors + (terminal to error)
    )

    /** After the link dropped: only the answers of [going] are still on their way. */
    internal fun dropped(going: Set<String>, lost: Map<String, String>) = copy(
        picking = picking.filterKeys { it in going },
        acting = acting.intersect(going),
        ticks = ticks.filterKeys { it in going },
        answered = emptyMap(),
        errors = errors + lost
    )
}

/**
 * A dialog as one wait showed it: the same question asked again reads the same, and only
 * the wait's [ts] tells them apart.
 */
data class AskedDialog(val id: String, val ts: Long)

internal val AgentDialogRead.asked: AskedDialog? get() = dialog?.let { AskedDialog(it.id, ts) }

/** What became of an answer written in a dialog's box. */
sealed interface WriteOutcome {
    data object Taken : WriteOutcome

    /** The Mac turned it down, with why. */
    data class Refused(val error: String) : WriteOutcome {
        /**
         * Whether that is because its question has gone from the screen or another took its
         * place, rather than something the user can put right (PROTOCOL.md, `answerAgent`).
         */
        val gone: Boolean get() = GONE.any { it in error }

        private companion object {
            val GONE = listOf("already answered", "question changed", "isn't on the screen")
        }
    }

    /** The Mac never answered. */
    data class Unreached(val error: String) : WriteOutcome
}

/** An own choice written for a pick-many question, not added yet; [done] hears how it went. */
class AskWords(
    val option: AgentDialogOption,
    val text: String,
    val done: (WriteOutcome) -> Unit = {}
)

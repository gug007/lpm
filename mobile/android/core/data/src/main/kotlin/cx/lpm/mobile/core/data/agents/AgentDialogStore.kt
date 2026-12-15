package cx.lpm.mobile.core.data.agents

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.actOnAgentDialog
import cx.lpm.mobile.core.data.client.actOnMcpForm
import cx.lpm.mobile.core.data.client.pickAgentDialog
import cx.lpm.mobile.core.data.client.requestAgentDialog
import cx.lpm.mobile.core.data.client.writeAgentDialog
import cx.lpm.mobile.core.data.session.GenerationTimeout
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.AgentFormAction
import cx.lpm.mobile.core.model.Haptic
import cx.lpm.mobile.core.model.HapticCue
import cx.lpm.mobile.core.model.McpFormAction
import cx.lpm.mobile.core.model.next
import java.util.UUID
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

/** The dialogs waiting agents show, and the picks made from them, by terminal id. */
data class AgentDialogState(
    /** What each terminal's waiting report shows. */
    val reads: Map<String, AgentDialogRead> = emptyMap(),
    /** The option on its way to the Mac. */
    val picking: Map<String, String> = emptyMap(),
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

/**
 * The dialogs agents wait on (iOS `AgentDialogStore`): asked for while a waiting
 * agent's row is on screen, and answered from it with one of their options — the
 * desktop sidebar's question card (SidebarAgentAsk.tsx).
 */
class AgentDialogStore(private val session: MacSession) : SessionStore {
    private val mutable = MutableStateFlow(AgentDialogState())
    val state: StateFlow<AgentDialogState> = mutable.asStateFlow()

    private val timers = GenerationTimeout<String>(session.scope)

    /** Picks and form actions sent, by request id. */
    private val sent = mutableMapOf<String, Sent>()

    /** Terminals whose form action went through, waiting on the screen's next read. */
    private val redrawing = mutableSetOf<String>()

    /** An MCP form action waiting on the words written before it to show, by terminal id. */
    private val queued = mutableMapOf<String, McpFormAction>()

    private val start = AgentDialogStart(timers) { project, terminal ->
        client?.requestAgentDialog(project, terminal, start = true)
    }

    private val wait = AgentDialogWait(
        timers,
        session.foreground,
        busy = { terminal -> mutable.value.let { terminal in it.picking || terminal in it.acting } }
    ) { project, terminal -> client?.requestAgentDialog(project, terminal) }

    /**
     * A pick, written answer or form action: its terminal, the dialog it was made in, what
     * it leaves, whether it was written, and who waits on the Mac's word.
     */
    private data class Sent(
        val terminal: String,
        val dialog: String,
        val after: After,
        val written: Boolean = false,
        val done: ((WriteOutcome) -> Unit)? = null
    )

    private enum class After {
        /** The dialog goes: the agent moves on. */
        Ends,

        /** A pick that leaves the dialog changed: a box ticked, a form's next question. */
        Changes,

        /**
         * A form action, or an answer written in a box that doesn't end the dialog, which
         * may leave its id as it was.
         */
        Redraws
    }

    private val client: LpmClient? get() = session.client

    val available: Boolean
        get() = client?.hostFeatures?.contains(LpmClient.AGENT_DIALOG_FEATURE) == true

    /** The Mac takes a form's tabs, steps, moves, notes and cancel. */
    val formAvailable: Boolean
        get() = client?.hostFeatures?.contains(LpmClient.AGENT_DIALOG_FORM_FEATURE) == true

    /** The Mac writes an answer in a dialog's text box, so the card does without the tab. */
    val inputAvailable: Boolean
        get() = client?.hostFeatures?.contains(LpmClient.AGENT_DIALOG_INPUT_FEATURE) == true

    /** The Mac reads an MCP server's form and fills it in. */
    val mcpFormAvailable: Boolean
        get() = client?.hostFeatures?.contains(LpmClient.AGENT_DIALOG_MCP_FORM_FEATURE) == true

    /** The Mac reads the question an agent asks before it starts, and answers it. */
    val startAvailable: Boolean
        get() = available &&
            client?.hostFeatures?.contains(LpmClient.AGENT_DIALOG_START_FEATURE) == true

    /** The Mac takes words with a permission prompt's yes and no, as Tab amends them. */
    val amendAvailable: Boolean
        get() = inputAvailable &&
            client?.hostFeatures?.contains(LpmClient.AGENT_DIALOG_AMEND_FEATURE) == true

    override fun wire(client: LpmClient) {
        client.onAgentDialog = ::apply
        client.onAgentDialogAnswer = ::applyAnswer
        client.onDrew = { terminal ->
            start.drew(terminal)
            if (terminal !in start) wait.drew(terminal)
        }
    }

    override fun reset() {
        timers.cancelAll()
        sent.clear()
        redrawing.clear()
        queued.clear()
        start.reset()
        wait.reset()
        mutable.value = AgentDialogState()
    }

    /**
     * Asks for the dialog while the agent waits and its row is on screen. A CLI can
     * draw it a moment after its hook reports the wait, so a read with no dialog is
     * tried again a few times, and while the row stays, again after the terminal draws
     * ([AgentDialogWait]), all while the app is on screen.
     */
    suspend fun follow(project: String, terminal: String, key: String) {
        if (!available) return
        wait.follow(project, terminal, key) {
            for (seconds in FOLLOW_DELAYS_S) {
                wait.shown()
                client?.requestAgentDialog(project, terminal)
                delay(seconds * 1_000)
                if (state.value.read(terminal, key) != null) break
            }
        }
    }

    /** Has the Mac read [terminal]'s screen once, for the Agents widget. */
    fun look(project: String, terminal: String) {
        client?.requestAgentDialog(project, terminal)
    }

    /** Asks what the agent asks before it starts while the tab's chat reads it ([AgentDialogStart]). */
    suspend fun followStart(project: String, terminal: String) {
        if (startAvailable) start.follow(project, terminal)
    }

    /**
     * What an agent asks before it starts, while its chat reads the screen for it: Enter
     * would pick its highlighted answer, so nothing may be sent meanwhile.
     */
    fun asksBeforeStart(terminal: String): AgentDialogRead? =
        if (terminal in start) state.value.read(terminal, "") else null

    /** The agent was stopped: what it asked is gone. */
    fun forget(terminal: String) {
        queued -= terminal
        if (terminal in mutable.value.reads) mutable.update { it.copy(reads = it.reads - terminal) }
    }

    /** A read from the Mac: a dialog that changed or went away drops what was said of the last. */
    fun apply(read: AgentDialogRead) {
        val terminal = read.terminalId
        if (terminal.isEmpty()) return
        val redrawn = redrawing.remove(terminal)
        val next = if (redrawn) queued.remove(terminal) else null
        // No report stands for the question asked before the agent starts, so only its
        // going says the agent moved on.
        val reportEnded = read.key.isEmpty() && terminal !in start
        mutable.update { s ->
            val shown = s.answered[terminal]
            val movedOn = shown != null && (reportEnded || read.dialog?.id != shown)
            val changed = s.reads[terminal]?.dialog?.id != read.dialog?.id
            s.copy(
                reads = s.reads + (terminal to read),
                answered = if (movedOn) s.answered - terminal else s.answered,
                errors = if (changed) s.errors - terminal else s.errors,
                acting = if (redrawn) s.acting - terminal else s.acting
            )
        }
        if (next != null && read.dialog?.mcpForm != null) send(next, read)
    }

    fun pick(option: AgentDialogOption, read: AgentDialogRead) {
        val dialog = read.dialog ?: return
        val after = if (dialog.ends(option)) After.Ends else After.Changes
        answer(option, read, after) { client, reqId ->
            client.pickAgentDialog(read, option.key, reqId)
        }
    }

    /**
     * Answers with [text] in [option]'s text box, with a yes when [approve]. In a pick-many
     * question the text ticks the box, and in a form it answers the question on screen;
     * both leave the dialog to be read again. An [AgentDialogOption.amends] box answers its
     * option with the text, as Tab amends it. [done] hears what became of it. False, with
     * nothing sent, when the answer can't go now.
     */
    fun write(
        option: AgentDialogOption,
        text: String,
        approve: Boolean,
        read: AgentDialogRead,
        done: ((WriteOutcome) -> Unit)? = null
    ): Boolean {
        val dialog = read.dialog ?: return false
        if (!inputAvailable || !option.input || (option.amends && !amendAvailable)) return false
        if (text.isBlank() && option.checked == null) return false
        val after = if (dialog.ends(option)) After.Ends else After.Redraws
        return answer(option, read, after, written = true, done = done) { client, reqId ->
            client.writeAgentDialog(read, option.key, text, approve && option.approves, reqId)
        }
    }

    private fun answer(
        option: AgentDialogOption,
        read: AgentDialogRead,
        after: After,
        written: Boolean = false,
        done: ((WriteOutcome) -> Unit)? = null,
        send: (LpmClient, String) -> Unit
    ): Boolean {
        val dialog = read.dialog ?: return false
        val terminal = read.terminalId
        if (terminal in state.value.picking || terminal in state.value.acting) return false
        val client = client ?: return false
        val reqId = UUID.randomUUID().toString()
        sent[reqId] = Sent(terminal, dialog.id, after, written, done)
        mutable.update {
            it.copy(picking = it.picking + (terminal to option.key), errors = it.errors - terminal)
        }
        send(client, reqId)
        expire(reqId, terminal)
        return true
    }

    /** Works the form [read] shows the way its keys do. Cancel ends it, as an answer does. */
    fun act(action: AgentFormAction, read: AgentDialogRead) {
        val dialog = read.dialog ?: return
        val terminal = read.terminalId
        val s = state.value
        if (!formAvailable || terminal in s.picking || terminal in s.acting) return
        val client = client ?: return
        val reqId = UUID.randomUUID().toString()
        val after = if (action == AgentFormAction.Cancel) After.Ends else After.Redraws
        sent[reqId] = Sent(terminal, dialog.id, after)
        mutable.update { it.copy(acting = it.acting + terminal, errors = it.errors - terminal) }
        client.actOnAgentDialog(read, action, reqId)
        expire(reqId, terminal)
    }

    /**
     * Fills in the MCP server's form [read] shows the way its keys do; Accept and Decline
     * end it. With [first] (words written in its text field and not sent yet), that goes
     * first, and [action] once the form shows it.
     */
    fun act(action: McpFormAction, read: AgentDialogRead, first: McpFormAction? = null) {
        val s = state.value
        val terminal = read.terminalId
        if (read.dialog?.mcpForm == null || !mcpFormAvailable) return
        if (terminal in s.picking || terminal in s.acting) return
        if (first == null) queued -= terminal else queued[terminal] = action
        send(first ?: action, read)
    }

    private fun send(action: McpFormAction, read: AgentDialogRead) {
        val dialog = read.dialog ?: return
        val form = dialog.mcpForm ?: return
        val client = client ?: return
        val terminal = read.terminalId
        val reqId = UUID.randomUUID().toString()
        sent[reqId] = Sent(terminal, dialog.id, if (action.ends) After.Ends else After.Redraws)
        mutable.update { it.copy(acting = it.acting + terminal, errors = it.errors - terminal) }
        client.actOnMcpForm(read, action, reqId)
        // The Mac types the keys a fifth of a second apart before it answers.
        expire(reqId, terminal, PICK_TIMEOUT_MS + KEY_MS * action.keys(form))
    }

    private fun expire(reqId: String, terminal: String, ms: Long = PICK_TIMEOUT_MS) {
        timers.arm(reqId, ms) {
            val gone = sent.remove(reqId) ?: return@arm
            queued -= terminal
            mutable.update {
                it.copy(
                    picking = it.picking - terminal,
                    acting = it.acting - terminal,
                    errors = it.errors + (terminal to UNREACHED_ERROR)
                )
            }
            gone.done?.invoke(WriteOutcome.Unreached(UNREACHED_ERROR))
        }
    }

    /**
     * The Mac's word on a pick, a written answer or a form action. False when [reqId] isn't
     * one of this store's.
     */
    fun applyAnswer(reqId: String, error: String?): Boolean {
        val pick = sent.remove(reqId) ?: return false
        timers.cancel(reqId)
        val terminal = pick.terminal
        if (error != null) {
            queued -= terminal
            mutable.update {
                it.copy(
                    picking = it.picking - terminal,
                    acting = it.acting - terminal,
                    errors = it.errors + (terminal to error),
                    feedback = it.feedback.next(Haptic.Error)
                )
            }
            refresh(terminal)
            pick.done?.invoke(WriteOutcome.Refused(error))
            return true
        }
        pick.done?.invoke(WriteOutcome.Taken)
        val written = if (pick.written) mapOf(terminal to reqId) else emptyMap()
        if (pick.after == After.Redraws) {
            redrawing += terminal
            mutable.update {
                it.copy(
                    picking = it.picking - terminal,
                    acting = it.acting + terminal,
                    written = it.written + written
                )
            }
            timers.arm("$reqId/redraw", REDRAW_MS) { refresh(terminal) }
            timers.arm("$reqId/late", LATE_REDRAW_MS) { refresh(terminal) }
            return true
        }
        mutable.update {
            it.copy(
                picking = it.picking - terminal,
                acting = it.acting - terminal,
                answered = it.answered + (terminal to pick.dialog),
                written = it.written + written
            )
        }
        if (pick.after == After.Changes) {
            timers.arm("$reqId/redraw", REDRAW_MS) { refresh(terminal) }
        }
        timers.arm("$reqId/refresh", NO_EFFECT_MS) { refresh(terminal) }
        timers.arm("$reqId/check", NO_EFFECT_MS + RECHECK_MS) {
            val s = state.value
            val stillShown = s.reads[terminal]?.dialog?.id == pick.dialog
            if (s.answered[terminal] != pick.dialog || !stillShown) return@arm
            mutable.update {
                it.copy(
                    answered = it.answered - terminal,
                    errors = it.errors + (terminal to NO_EFFECT_ERROR)
                )
            }
        }
        return true
    }

    private fun refresh(terminal: String) {
        val read = state.value.reads[terminal] ?: return
        client?.requestAgentDialog(read.project, terminal, start = terminal in start)
    }

    private companion object {
        val FOLLOW_DELAYS_S = listOf(1L, 2L, 4L, 8L, 15L)
        const val PICK_TIMEOUT_MS = 10_000L
        const val KEY_MS = 250L

        // How long a pick that reached the Mac may leave its dialog on screen before the
        // card says it didn't get through (the desktop's NO_EFFECT_MS).
        const val NO_EFFECT_MS = 2_500L
        const val RECHECK_MS = 1_500L

        // A ticked box, a form's next question or its preview shows on the Mac's screen
        // almost at once; read once more, should it have drawn late.
        const val REDRAW_MS = 300L
        const val LATE_REDRAW_MS = 1_200L
        const val NO_EFFECT_ERROR = "The answer didn't reach the agent. Open the tab to check."
        const val UNREACHED_ERROR = "Couldn't reach your Mac. Try again."
    }
}

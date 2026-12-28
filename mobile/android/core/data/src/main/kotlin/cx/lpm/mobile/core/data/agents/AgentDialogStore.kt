package cx.lpm.mobile.core.data.agents

import cx.lpm.mobile.core.data.agents.AgentDialogSent.After
import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.actOnAgentDialog
import cx.lpm.mobile.core.data.client.actOnMcpForm
import cx.lpm.mobile.core.data.client.isQueued
import cx.lpm.mobile.core.data.client.pickAgentDialog
import cx.lpm.mobile.core.data.client.requestAgentDialog
import cx.lpm.mobile.core.data.client.withdraw
import cx.lpm.mobile.core.data.client.writeAgentDialog
import cx.lpm.mobile.core.data.session.GenerationTimeout
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.AgentAskTicks
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.AgentFormAction
import cx.lpm.mobile.core.model.Haptic
import cx.lpm.mobile.core.model.McpFormAction
import cx.lpm.mobile.core.model.holds
import cx.lpm.mobile.core.model.next
import java.util.UUID
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

/**
 * The dialogs agents wait on (iOS `AgentDialogStore`): asked for while a waiting
 * agent's row is on screen, and answered from it with one of their options — the
 * desktop sidebar's question card (SidebarAgentAsk.tsx).
 */
class AgentDialogStore(private val session: MacSession) :
    AgentDialogFeatures(session),
    SessionStore {
    private val mutable = MutableStateFlow(AgentDialogState())
    val state: StateFlow<AgentDialogState> = mutable.asStateFlow()

    private val timers = GenerationTimeout<String>(session.scope)

    /** Picks and form actions sent, by request id. */
    private val sent = mutableMapOf<String, AgentDialogSent>()

    /** Terminals whose form action went through, waiting on the screen's next read. */
    private val redrawing = mutableSetOf<String>()

    /** An MCP form action waiting on the words written before it to show, by terminal id. */
    private val queued = mutableMapOf<String, McpFormAction>()

    /** The own choice among a terminal's [AgentDialogState.ticks]. */
    private val words = mutableMapOf<String, AskWords>()

    private val start = AgentDialogStart(timers) { project, terminal ->
        client?.requestAgentDialog(project, terminal, start = true)
    }

    private val wait = AgentDialogWait(
        timers,
        session,
        busy = { terminal -> mutable.value.let { terminal in it.picking || terminal in it.acting } }
    ) { project, terminal -> client?.requestAgentDialog(project, terminal) }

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
        words.clear()
        start.reset()
        wait.reset()
        mutable.value = AgentDialogState()
    }

    /**
     * The link dropped, and with it what the Mac was still to say: a card waiting on that
     * can be answered again. An answer that never left the phone still waits for the link,
     * until it's called failed.
     */
    override fun onConnectionReset() {
        val client = client
        val lost = sent.filterKeys { client?.isQueued(it) != true }
        sent -= lost.keys
        val going = sent.values.map { it.terminal }.toSet()
        timers.cancelAll { it !in sent }
        redrawing.clear()
        queued.keys.retainAll(going)
        words.keys.retainAll(going)
        start.reset()
        wait.reset()
        mutable.update { s ->
            s.dropped(going, lost.values.associate { it.terminal to UNREACHED_ERROR })
        }
        lost.values.forEach { it.done?.invoke(WriteOutcome.Unreached(UNREACHED_ERROR)) }
    }

    /**
     * Asks for the dialog while the agent waits and its row is on screen. A CLI can
     * draw it a moment after its hook reports the wait, so a read with no dialog is
     * tried again a few times, and while the row stays, again after the terminal draws
     * ([AgentDialogWait]), all while the app is on screen and the link is up.
     */
    suspend fun follow(project: String, terminal: String, key: String) {
        wait.shown()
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
    fun asksBeforeStart(terminal: String): AgentDialogRead? = if (terminal in start) {
        state.value.read(terminal, "")?.takeUnless { it.dialog?.aside == true }
    } else {
        null
    }

    /** The agent was stopped: what it asked is gone. */
    fun forget(terminal: String) {
        queued -= terminal
        words -= terminal
        if (terminal in mutable.value.reads) {
            mutable.update { it.copy(reads = it.reads - terminal, ticks = it.ticks - terminal) }
        }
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
        val answered = mutable.value.answered[terminal]
        val ticks = mutable.value.ticks[terminal]
        val movedOn = answered != null &&
            (reportEnded || read.asked != answered || ticks?.wrote(read.dialog) == true)
        val tick = ticks?.takeIf { movedOn && answered.ts == read.ts }?.next(read.dialog)
        mutable.update { s ->
            val changed = s.reads[terminal]?.asked != read.asked
            s.copy(
                reads = s.reads + (terminal to read),
                answered = if (movedOn) s.answered - terminal else s.answered,
                errors = if (changed) s.errors - terminal else s.errors,
                acting = if (redrawn) s.acting - terminal else s.acting,
                ticks = when {
                    tick != null -> s.ticks + (terminal to tick.first)
                    movedOn -> s.ticks - terminal
                    else -> s.ticks
                }
            )
        }
        val own = words[terminal]
        when {
            tick == null -> if (movedOn) words -= terminal
            tick.first.text != null && own != null -> add(own, read)
            else -> send(tick.second, read)
        }
        if (next != null && read.dialog?.mcpForm != null) send(next, read)
    }

    /**
     * Boxes ticked one right after another, and then Submit, go in their order. [adding], a
     * pick-many question's own choice written and not added yet, goes in before Submit.
     * [done] hears what became of a pick that goes at once.
     */
    fun pick(
        option: AgentDialogOption,
        read: AgentDialogRead,
        adding: AskWords? = null,
        done: ((WriteOutcome) -> Unit)? = null
    ) {
        val dialog = read.dialog ?: return
        val terminal = read.terminalId
        // Words its box holds already have nothing to add.
        val own = adding?.takeUnless { it.option.holds(it.text) }
        if (own == null) adding?.done?.invoke(WriteOutcome.Taken)
        val going = state.value.ticks[terminal]
        if (going != null) {
            val row = if (own == null) going else going.adding(own.text, own.option) ?: return
            val more = row + option ?: return
            if (own != null) words[terminal] = own
            mutable.update { it.copy(ticks = it.ticks + (terminal to more)) }
            return
        }
        if (own != null) {
            val row = AgentAskTicks.writing(own.text, own.option, dialog)?.plus(option) ?: return
            if (!add(own, read)) return
            words[terminal] = own
            mutable.update { it.copy(ticks = it.ticks + (terminal to row)) }
            return
        }
        val first = AgentAskTicks.of(option, dialog)
        if (send(option, read, done) && first != null) {
            mutable.update { it.copy(ticks = it.ticks + (terminal to first)) }
        }
    }

    /** Puts [own] in its box, one of the row of ticks. */
    private fun add(own: AskWords, read: AgentDialogRead): Boolean =
        answer(own.option, read, After.Changes, written = true, done = own.done) { client, reqId ->
            client.writeAgentDialog(read, own.option.key, own.text, approve = false, reqId)
        }

    private fun send(
        option: AgentDialogOption,
        read: AgentDialogRead,
        done: ((WriteOutcome) -> Unit)? = null
    ): Boolean {
        val dialog = read.dialog ?: return false
        val after = if (dialog.ends(option)) After.Ends else After.Changes
        return answer(option, read, after, done = done) { client, reqId ->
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
        val asked = read.asked ?: return false
        val terminal = read.terminalId
        if (terminal in state.value.picking || terminal in state.value.acting) return false
        val client = client ?: return false
        val reqId = UUID.randomUUID().toString()
        sent[reqId] = AgentDialogSent(terminal, asked, after, written, done)
        mutable.update {
            it.copy(picking = it.picking + (terminal to option.key), errors = it.errors - terminal)
        }
        send(client, reqId)
        expire(reqId, terminal)
        return true
    }

    /**
     * Works the form [read] shows the way its keys do. Cancel ends it, as an answer does.
     * [done] hears what became of it.
     */
    fun act(
        action: AgentFormAction,
        read: AgentDialogRead,
        done: ((WriteOutcome) -> Unit)? = null
    ) {
        val asked = read.asked ?: return
        val terminal = read.terminalId
        val s = state.value
        if (!formAvailable || terminal in s.picking || terminal in s.acting) return
        val client = client ?: return
        val reqId = UUID.randomUUID().toString()
        val after = if (action == AgentFormAction.Cancel) After.Ends else After.Redraws
        sent[reqId] = AgentDialogSent(terminal, asked, after, done = done)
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
        val asked = read.asked ?: return
        val form = read.dialog?.mcpForm ?: return
        val client = client ?: return
        val terminal = read.terminalId
        val reqId = UUID.randomUUID().toString()
        // The agent keeps up an accepted form it can't take, with a field missing or
        // wrong, so it only counts as answered once it has gone from the screen.
        val after = if (action == McpFormAction.Decline) After.Ends else After.Redraws
        sent[reqId] = AgentDialogSent(terminal, asked, after)
        mutable.update { it.copy(acting = it.acting + terminal, errors = it.errors - terminal) }
        client.actOnMcpForm(read, action, reqId)
        // The Mac types the keys a fifth of a second apart before it answers.
        expire(reqId, terminal, PICK_TIMEOUT_MS + KEY_MS * action.keys(form))
    }

    /** What was to go once the answer on its way had: that one failed. */
    private fun forgetNext(terminal: String) {
        queued -= terminal
        words -= terminal
    }

    private fun expire(reqId: String, terminal: String, ms: Long = PICK_TIMEOUT_MS) {
        timers.arm(reqId, ms) {
            val gone = sent.remove(reqId) ?: return@arm
            client?.withdraw(reqId)
            forgetNext(terminal)
            mutable.update { it.failed(terminal, UNREACHED_ERROR) }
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
            forgetNext(terminal)
            mutable.update {
                it.failed(terminal, error).copy(feedback = it.feedback.next(Haptic.Error))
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
                answered = it.answered + (terminal to pick.asked),
                written = it.written + written
            )
        }
        if (pick.after == After.Changes) {
            timers.arm("$reqId/redraw", REDRAW_MS) { refresh(terminal) }
        }
        timers.arm("$reqId/refresh", NO_EFFECT_MS) { refresh(terminal) }
        timers.arm("$reqId/check", NO_EFFECT_MS + RECHECK_MS) {
            val s = state.value
            val stillShown = s.reads[terminal]?.asked == pick.asked
            if (s.answered[terminal] != pick.asked || !stillShown) return@arm
            mutable.update {
                it.copy(
                    answered = it.answered - terminal,
                    ticks = it.ticks - terminal,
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

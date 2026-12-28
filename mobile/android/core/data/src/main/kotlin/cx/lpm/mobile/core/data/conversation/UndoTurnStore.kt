package cx.lpm.mobile.core.data.conversation

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.undoFile
import cx.lpm.mobile.core.data.client.undoFilePlan
import cx.lpm.mobile.core.data.client.undoTurn
import cx.lpm.mobile.core.data.client.undoTurnPlan
import cx.lpm.mobile.core.data.client.undoTurnRedo
import cx.lpm.mobile.core.data.client.undoTurns
import cx.lpm.mobile.core.data.session.MacAnswer
import cx.lpm.mobile.core.data.session.MacRequestError
import cx.lpm.mobile.core.data.session.MacRequests
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.ConversationRewind
import cx.lpm.mobile.core.model.TurnCheckpoint
import cx.lpm.mobile.core.model.TurnToast
import cx.lpm.mobile.core.model.UndoPlan
import cx.lpm.mobile.core.model.UndoTarget
import cx.lpm.mobile.core.model.UndoTurnAsk
import cx.lpm.mobile.core.protocol.UndoTurnPlanReply
import cx.lpm.mobile.core.protocol.UndoTurnRedoReply
import cx.lpm.mobile.core.protocol.UndoTurnReply
import cx.lpm.mobile.core.protocol.UndoTurnsReply
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** The undo asked about, the toast it shows, and the tabs whose undo is asking the Mac first. */
data class UndoTurnState(
    val ask: UndoTurnAsk? = null,
    val toast: TurnToast? = null,
    val checking: Set<String> = emptySet()
)

/** A tab's turns lpm can undo, newest first, or why they couldn't be read. */
data class UndoableTurns(val turns: List<TurnCheckpoint>?, val error: String?)

/**
 * Undoing an agent's turn, or one file of it (PROTOCOL.md, Undoing an agent's turn): asks
 * the Mac what undoing would do, asks the reader, undoes, and offers to bring the files
 * back (iOS `AppModel+UndoTurn`, the desktop's undoTurn/useUndoTurn.ts).
 */
class UndoTurnStore(private val session: MacSession) : SessionStore {
    private val mutable = MutableStateFlow(UndoTurnState())
    val state: StateFlow<UndoTurnState> = mutable.asStateFlow()
    private val lists = MacRequests<UndoTurnsReply>(LIST_TIMEOUT_MS)
    private val plans = MacRequests<UndoTurnPlanReply>(PLAN_TIMEOUT_MS)
    private val undos = MacRequests<UndoTurnReply>(UNDO_TIMEOUT_MS)
    private val redos = MacRequests<UndoTurnRedoReply>(UNDO_TIMEOUT_MS)
    private var lastId = 0L
    private var goes: Job? = null

    private val client: LpmClient? get() = session.client

    /** The Mac undoes a turn from the files lpm saved as it started. */
    val canUndoTurn: Boolean
        get() = client?.hostFeatures?.contains(LpmClient.UNDO_TURN_FEATURE) == true

    /** The Mac undoes only what a turn did to one of its files. */
    val canUndoFile: Boolean
        get() = canUndoTurn &&
            client?.hostFeatures?.contains(LpmClient.UNDO_FILE_FEATURE) == true

    override fun wire(client: LpmClient) {
        client.onUndoTurns = { lists.deliver(it.reqId, it) }
        client.onUndoTurnPlan = { plans.deliver(it.reqId, it) }
        client.onUndoTurn = { undos.deliver(it.reqId, it) }
        client.onUndoTurnRedo = { redos.deliver(it.reqId, it) }
    }

    override fun reset() {
        goes?.cancel()
        mutable.value = UndoTurnState()
        failAll()
    }

    override fun onConnectionReset() = failAll()

    private fun failAll() {
        lists.failAll()
        plans.failAll()
        undos.failAll()
        redos.failAll()
    }

    /** Asks the Mac what undoing [target]'s turn would do, then the reader whether to. */
    fun start(target: UndoTarget) {
        val client = client ?: return
        val file = target.file
        val can = if (file == null) canUndoTurn else canUndoFile
        if (!can || target.terminal in mutable.value.checking) return
        mutable.update { it.copy(checking = it.checking + target.terminal) }
        session.scope.launch {
            val answer = plans.ask {
                if (file == null) {
                    client.undoTurnPlan(target.checkpoint, target.paths, it)
                } else {
                    client.undoFilePlan(target.terminal, target.checkpoint, file.path, it)
                }
            }
            mutable.update { it.copy(checking = it.checking - target.terminal) }
            when (answer) {
                is MacAnswer.Reply -> {
                    val plan = answer.value.plan
                    if (plan == null) {
                        failed(target, answer.value.error)
                    } else {
                        mutable.update { it.copy(ask = UndoTurnAsk(target, plan, ++lastId)) }
                    }
                }

                is MacAnswer.None -> failed(target, answer.why.message)
            }
        }
    }

    /** A tap while the tab's agent works, which may be changing the same files. */
    fun hold(terminal: String) = show(terminal, TurnToast.Says.Wait)

    /** A long prompt's rest couldn't be read, and its start alone isn't handed over. */
    fun promptUnread(terminal: String) =
        failed(terminal, "Couldn't read the whole prompt. Try again in a moment.")

    /** A step's command couldn't be read, and what it's for alone isn't copied. */
    fun commandUnread(terminal: String) =
        failed(terminal, "Couldn't read the command. Try again in a moment.")

    /** The reader's answer to the undo asked about, once. */
    fun answer(ask: UndoTurnAsk, go: Boolean) {
        if (mutable.value.ask?.id != ask.id) return
        mutable.update { it.copy(ask = null) }
        val client = client ?: return
        if (!go) return
        val target = ask.target
        val file = target.file
        val alone = ask.plan.applies || file != null
        show(
            target.terminal,
            if (alone) TurnToast.Says.Undoing else TurnToast.Says.RewindingFiles,
            file = file
        )
        session.scope.launch {
            val answer = undos.ask {
                if (file == null) {
                    client.undoTurn(target.terminal, target.checkpoint, !alone, it)
                } else {
                    client.undoFile(target.terminal, target.checkpoint, file.path, it)
                }
            }
            when {
                answer is MacAnswer.None -> failed(target, answer.why.message)

                answer is MacAnswer.Reply && answer.value.error != null ->
                    failed(target, answer.value.error)

                answer is MacAnswer.Reply -> show(
                    target.terminal,
                    if (alone) TurnToast.Says.Undone else TurnToast.Says.FilesRewound,
                    undo = answer.value.undo,
                    tell = target.prompt,
                    file = file
                )
            }
        }
    }

    /** The toast's Undo: the files go back as they were before the undo. */
    fun bringBack(terminal: String, undo: String) {
        val client = client ?: return
        show(terminal, TurnToast.Says.BringingBack)
        session.scope.launch {
            when (val answer = redos.ask { client.undoTurnRedo(terminal, undo, it) }) {
                is MacAnswer.None -> failed(terminal, answer.why.message)

                is MacAnswer.Reply -> answer.value.error?.let { failed(terminal, it) }
                    ?: show(terminal, TurnToast.Says.FilesBack)
            }
        }
    }

    /** The turns [terminal]'s agent took that lpm can undo, newest first. */
    suspend fun turns(terminal: String): UndoableTurns {
        val client = client ?: return UndoableTurns(null, MacRequestError.Disconnected.message)
        return when (val answer = lists.ask { client.undoTurns(terminal, it) }) {
            is MacAnswer.Reply -> UndoableTurns(answer.value.turns, answer.value.error)
            is MacAnswer.None -> UndoableTurns(null, answer.why.message)
        }
    }

    /**
     * The rewind's [plan] with what lpm puts back, keeping its checkpoint only when lpm holds
     * every file Claude edited since: then lpm puts the files back and Claude only the
     * conversation.
     */
    suspend fun withLpmFiles(plan: ConversationRewind.Plan): ConversationRewind.Plan {
        val bare = plan.copy(checkpoint = null)
        val client = client
        val checkpoint = plan.checkpoint
        if (!canUndoTurn || client == null || checkpoint == null || plan.changed == 0) return bare
        val lpm: UndoPlan? = plans.request {
            client.undoTurnPlan(checkpoint, plan.paths, it, since = true)
        }?.plan
        if (lpm?.covered != true) return bare
        // An older Mac says nothing of the later turns, and puts every file back.
        val files = if (lpm.since) {
            ConversationRewind.Files(lpm.files, whole = !lpm.applies, lpm.others)
        } else {
            ConversationRewind.Files(plan.changed, whole = true, lpm.others)
        }
        return plan.copy(files = files)
    }

    /** A rewind that had lpm put the files back, with its Undo; [resend] for an edited copy sent next. */
    fun rewound(terminal: String, undo: String, resend: Boolean) = show(
        terminal,
        if (resend) TurnToast.Says.FilesRewound else TurnToast.Says.Rewound,
        undo = undo
    )

    /** Claude went back, but lpm couldn't put the files back, and [why]. */
    fun filesStayed(terminal: String, why: String) = show(
        terminal,
        TurnToast.Says.FilesStayed,
        error = why.takeIf(String::isNotEmpty)
    )

    fun dismiss(id: Long) = mutable.update { if (it.toast?.id == id) it.copy(toast = null) else it }

    private fun failed(target: UndoTarget, error: String?) =
        failed(target.terminal, error, target.file)

    private fun failed(terminal: String, error: String?, file: UndoTarget.File? = null) = show(
        terminal,
        TurnToast.Says.Failed,
        error = error ?: MacRequestError.TimedOut.message,
        file = file
    )

    /** Its time runs out with its tab off screen too, or its Undo would be there days later. */
    private fun show(
        terminal: String,
        says: TurnToast.Says,
        error: String? = null,
        undo: String? = null,
        tell: String? = null,
        file: UndoTarget.File? = null
    ) {
        val toast = TurnToast(
            ++lastId,
            terminal,
            says,
            error,
            undo?.takeIf(String::isNotEmpty),
            tell,
            file
        )
        mutable.update { it.copy(toast = toast) }
        goes?.cancel()
        if (toast.busy) return
        goes = session.scope.launch {
            delay(toast.visibleForMs)
            dismiss(toast.id)
        }
    }

    private companion object {
        const val LIST_TIMEOUT_MS = 20_000L
        const val PLAN_TIMEOUT_MS = 30_000L
        const val UNDO_TIMEOUT_MS = 60_000L
    }
}

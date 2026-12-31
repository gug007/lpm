package cx.lpm.mobile.core.data.terminals

import cx.lpm.mobile.core.data.agents.agentAsks
import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.claim
import cx.lpm.mobile.core.data.client.newTerminal
import cx.lpm.mobile.core.data.client.pinTerminal
import cx.lpm.mobile.core.data.client.recordHistory
import cx.lpm.mobile.core.data.client.renameTerminal
import cx.lpm.mobile.core.data.client.reorderTerminals
import cx.lpm.mobile.core.data.client.requestHistory
import cx.lpm.mobile.core.data.client.requestMentions
import cx.lpm.mobile.core.data.client.requestSlash
import cx.lpm.mobile.core.data.client.requestTerminals
import cx.lpm.mobile.core.data.client.resize
import cx.lpm.mobile.core.data.client.restartTerminal
import cx.lpm.mobile.core.data.client.sendEnter
import cx.lpm.mobile.core.data.client.sendInput
import cx.lpm.mobile.core.data.session.GenerationTimeout
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.session.UndoWindow
import cx.lpm.mobile.core.data.todos.TodosStore
import cx.lpm.mobile.core.model.LimitStop
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.model.shutFileList
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/**
 * Each project's terminals and each terminal's stream. The desktop creates and
 * closes terminals asynchronously, so a create shows a placeholder until a new id
 * appears and a close hides the row until the list confirms it — each with a
 * timeout that reloads the list so the screen converges on the Mac's truth.
 */
class TerminalsStore(internal val session: MacSession) : SessionStore {
    private val mutable = MutableStateFlow(TerminalsState())
    val state: StateFlow<TerminalsState> = mutable.asStateFlow()

    // Streams go straight to the newest screen showing the terminal; its emulator
    // holds the buffer, not this store.
    val screens = TerminalScreens()

    private val closed = MutableSharedFlow<String>(extraBufferCapacity = CLOSED_BUFFER)

    /** Terminals closed from this phone, so per-terminal state elsewhere can go too. */
    val closedTerminals: SharedFlow<String> = closed.asSharedFlow()

    private val seeded = MutableSharedFlow<String>(extraBufferCapacity = CLOSED_BUFFER)

    /** Terminals whose screen the Mac just sent, on opening or after the link came back. */
    val screensSent: SharedFlow<String> = seeded.asSharedFlow()

    // Ids present when a create was requested; a list with an id outside it means
    // the new terminal landed.
    private val creatingBaseline = mutableMapOf<String, Set<String>>()
    private val creatingTimeout = GenerationTimeout<String>(session.scope)

    /** New tabs waiting for a project's open ones to be known ([withKnownTabs]). */
    private val tabWaits = mutableMapOf<String, () -> Unit>()

    // A "switch to the terminal this run spawns" watcher per project; any newer
    // create intent replaces it, so a stale run can't trigger a switch.
    private val spawnCallbacks = mutableMapOf<String, (TerminalInfo) -> Unit>()

    // project → ids with a close in flight, filtered from incoming lists until the
    // desktop confirms, so a stale list can't flash the row back.
    private val closingTerminals = mutableMapOf<String, Set<String>>()
    private val closingTimeout = GenerationTimeout<String>(session.scope)

    // terminal id → a prompt to submit once its screen shows content ("Ask agent…"
    // opens a terminal that may not be on screen yet).
    private val queuedPrompts = mutableMapOf<String, QueuedPrompt>()

    internal val client: LpmClient? get() = session.client

    override fun wire(client: LpmClient) {
        val c = client
        c.onTerminals = ::applyTerminals
        c.onSlash = { id, commands ->
            mutable.update { it.copy(slashCommands = it.slashCommands + (id to commands)) }
        }
        c.onMentions = { project, entries, computers ->
            mutable.update {
                it.copy(
                    mentions = it.mentions + (project to entries),
                    mentionComputers = it.mentionComputers + (project to computers)
                )
            }
        }
        c.onHistory = { project, rows ->
            mutable.update {
                it.copy(
                    history =
                        it.history + (project to rows.filterNot { row -> row.isDraft })
                )
            }
        }
        c.onSeed = { id, cols, rows, data, reset ->
            screens.live(id).forEach { it.seed(cols, rows, data, reset) }
            seeded.tryEmit(id)
        }
        c.onSize = { id, cols, rows -> screens.live(id).forEach { it.size(cols, rows) } }
        c.onOutput = { id, data -> screens.live(id).forEach { it.output(data) } }
        c.onControl = { id, owner ->
            mutable.update {
                val owners = it.controlOwner - id
                it.copy(controlOwner = if (owner != null) owners + (id to owner) else owners)
            }
        }
        c.onExit = { id, code, gone ->
            mutable.update { it.recordingEnding(id, code, gone, session.env.clock.millis()) }
        }
        // A runAction/newTerminal the Mac couldn't execute: stop the placeholder.
        c.onActionFailed = { project, message ->
            creatingBaseline.remove(project)
            spawnCallbacks.remove(project)
            mutable.update { it.copy(creatingTerminals = it.creatingTerminals - project) }
            session.alerts.showError(message)
        }
    }

    /** The link dropped: terminals that ended just before it went down with lpm. */
    override fun onConnectionReset() {
        mutable.update { it.lostWithLink(session.env.clock.millis()) }
    }

    override fun reset() {
        tabCloseWindow.cancel()
        mutable.value = TerminalsState()
        creatingBaseline.clear()
        tabWaits.clear()
        creatingTimeout.cancelAll()
        spawnCallbacks.clear()
        closingTerminals.clear()
        closingTimeout.cancelAll()
        queuedPrompts.clear()
    }

    private fun applyTerminals(project: String, terminals: List<TerminalInfo>) {
        var list = terminals
        closingTerminals[project]?.let { closing ->
            // Ids gone from the list are confirmed closed; the rest stay hidden.
            val still = closing.intersect(terminals.map { it.id }.toSet())
            closingTerminals[project] = still
            if (still.isEmpty()) closingTerminals.remove(project)
            list = list.filterNot { it.id in still }
        }
        mutable.update { it.copy(terminals = it.terminals + (project to list)) }
        noteSpawned(project, list)
        tabsArrived(project)
    }

    private fun noteSpawned(project: String, list: List<TerminalInfo>) {
        val base = creatingBaseline[project] ?: return
        val fresh = list.firstOrNull { it.id !in base } ?: return
        creatingBaseline.remove(project)
        mutable.update { it.copy(creatingTerminals = it.creatingTerminals - project) }
        spawnCallbacks[project]?.let { callback ->
            callback(fresh)
            spawnCallbacks.remove(project)
        }
    }

    // MARK: terminal screens

    /**
     * A screen showing `id` appeared. Every screen subscribes, so a second copy of an
     * open terminal gets its own fresh seed; an old ending is asked about again —
     * a terminal lpm lost while restarting can be back. A screen that opens on its
     * chat leaves control where it is.
     */
    fun openTerminalScreen(id: String, key: Any, hooks: TerminalHooks, chat: Boolean = false) {
        screens.open(id, key, hooks)
        client?.showChat(id, chat)
        if (id in state.value.endedTerminals) {
            mutable.update { it.copy(endedTerminals = it.endedTerminals - id) }
        }
        client?.subscribe(id)
    }

    /** The screen is out of sight, up only until its messages are in. */
    fun leaveTerminalScreen(id: String, key: Any) = letGo(id, screens.leave(id, key))

    fun closeTerminalScreen(id: String, key: Any) = letGo(id, screens.close(id, key))

    private fun letGo(id: String, closed: TerminalScreens.Closed) {
        when (closed) {
            TerminalScreens.Closed.Covered -> Unit

            // The copy underneath stopped receiving while the newer one was up.
            TerminalScreens.Closed.Revealed -> client?.subscribe(id)

            TerminalScreens.Closed.Unseen -> client?.leave(id)

            TerminalScreens.Closed.Last -> client?.unsubscribe(id)
        }
    }

    /** A fresh seed for a terminal whose web view restarted empty. */
    fun reseed(id: String) {
        client?.subscribe(id)
    }

    /** Catch a terminal still on screen up on what it missed while the app was away. */
    fun resync(id: String) {
        client?.resync(id)
    }

    fun input(id: String, data: String) {
        client?.sendInput(id, data)
    }

    fun pressEnter(id: String, again: Boolean) {
        client?.sendEnter(id, again)
    }

    /**
     * Only the owner drives the shared PTY size; a non-owner doesn't even send. A chat
     * draws no screen, so it has no size to give.
     */
    fun resize(id: String, cols: Int, rows: Int) {
        if (isControlled(id) && client?.showsChat(id) != true) client?.resize(id, cols, rows)
    }

    /** The screen switched between the terminal's chat and its terminal view. */
    fun showChat(id: String, chat: Boolean) {
        client?.showChat(id, chat)
    }

    fun showsChat(id: String): Boolean = client?.showsChat(id) == true

    /**
     * Whether this phone renders the terminal live: it owns it, or ownership is
     * unknown/unclaimed (so a terminal only this phone shows never turns into a
     * placeholder).
     */
    fun isControlled(id: String): Boolean {
        val owner = state.value.controlOwner[id] ?: return true
        return owner.kind == "mobile" && owner.id == client?.deviceId
    }

    /** The owner's friendly name, for the placeholder ("Active on <name>"). */
    fun controlOwnerLabel(id: String): String {
        val owner = state.value.controlOwner[id] ?: return "another device"
        if (owner.kind == "window") session.state.value.activeRecord?.let { return it.displayName }
        return owner.label
    }

    /** "Take control": this phone becomes the owner; the previous one gets the placeholder. */
    fun claimControl(id: String) {
        client?.claim(id)
    }

    /** Told of each composed message that went out, and whether its chat stays where it is. */
    var onSubmitted: ((id: String, text: String, stay: Boolean) -> Unit)? = null

    /**
     * Send a composed message through the web view (which wraps it as a bracketed
     * paste when the program enabled that, then submits). False — so the composer
     * keeps the text — when it can't go out now: no live link (keystrokes are never
     * replayed), a link still being checked, or no screen showing the terminal. With
     * [stay], the terminal's chat doesn't scroll to it. [todo] is the to-do the message
     * is, put in this tab's prompt box: it shows Running here.
     */
    fun submit(id: String, text: String, stay: Boolean = false, todo: String? = null): Boolean {
        val screen = screens.current(id)
        if (!session.state.value.isReady || client?.isVerifying == true ||
            screen == null
        ) {
            return false
        }
        if (id in state.value.endedTerminals) return false
        val opencode = state.value.terminals.values.any { tabs ->
            tabs.any { it.id == id && it.cli == "opencode" }
        }
        screen.submit(if (opencode) shutFileList(text) else text)
        onSubmitted?.invoke(id, text, stay)
        if (todo != null) {
            session.stores.filterIsInstance<TodosStore>().firstOrNull()?.noteSent(todo, id)
        }
        return true
    }

    /**
     * Whether a message submitted from here is still on its way into the terminal: an
     * agent that is starting takes it once it's up.
     */
    fun isSubmitting(id: String): Boolean = screens.live(id).any { it.submitting() }

    /**
     * A send that failed only because the link is down or still being checked: the
     * terminal is still open on the Mac, so the prompt can wait for it.
     */
    fun promptCanWait(id: String): Boolean {
        val link = session.state.value
        if (link.demoMode || id in state.value.endedTerminals) return false
        return !link.isReady || client?.isVerifying == true
    }

    /**
     * Submit [prompt] into the terminal once a screen shows it; [onTaken] when one does, or
     * when it's put in the terminal's prompt box instead, as its agent asks something.
     */
    fun queuePrompt(id: String, prompt: String, onTaken: () -> Unit = {}) {
        queuedPrompts[id] = QueuedPrompt(prompt, onTaken)
    }

    /** Take back a prompt no screen has taken yet. */
    fun unqueuePrompt(id: String) {
        queuedPrompts.remove(id)
    }

    /**
     * A screen showing the terminal rendered its first content: a queued prompt goes
     * in, after a moment for xterm to apply the seed (which turns on the running
     * program's bracketed-paste mode) before the paste lands.
     */
    fun contentShown(id: String) {
        val queued = queuedPrompts.remove(id) ?: return
        queued.onTaken()
        session.scope.launch {
            delay(QUEUED_PROMPT_DELAY_MS)
            val project = state.value.terminals.entries
                .firstOrNull { (_, tabs) -> tabs.any { it.id == id } }?.key.orEmpty()
            val asks = session.agentAsks(project, id)
            if (asks || !submit(id, queued.text)) {
                session.composerPrompts()?.keep(id, project, queued.text, asks)
            }
        }
    }

    /** The phone's own scrollback for the "terminal output" mention ("" with no screen). */
    fun captureTerminalOutput(id: String, lines: Int, done: (String) -> Unit) {
        val screen = screens.current(id) ?: return done("")
        screen.capture(lines, done)
    }

    // MARK: the terminal list

    fun loadTerminals(project: String) {
        client?.requestTerminals(project)
    }

    fun newTerminal(project: String) = spawnTerminal(project, "New tab") { it.newTerminal(project) }

    /**
     * Runs [start], which opens a new tab in [project], once the project's open tabs are
     * known: the new one is told from them. A screen outside the project hasn't asked.
     */
    fun withKnownTabs(project: String, start: () -> Unit) {
        if (project in state.value.terminals || !session.state.value.isReady) return start()
        tabWaits[project] = start
        mutable.update { it.copy(creatingTerminals = it.creatingTerminals + project) }
        loadTerminals(project)
        creatingTimeout.arm(project, KNOWN_TABS_TIMEOUT_MS) { tabsArrived(project) }
    }

    private fun tabsArrived(project: String) {
        val start = tabWaits.remove(project) ?: return
        creatingTimeout.cancel(project)
        mutable.update { it.copy(creatingTerminals = it.creatingTerminals - project) }
        start()
    }

    /**
     * Ask the Mac for a tab with [send], show a placeholder row until it lands, then
     * hand it to [onSpawn].
     */
    fun spawnTerminal(
        project: String,
        verb: String,
        onSpawn: ((TerminalInfo) -> Unit)? = null,
        send: (LpmClient) -> Unit
    ) {
        session.whenConnected(verb, project) { c ->
            send(c)
            markTerminalCreating(project, onSpawn)
            reloadTerminalsSoon(project)
        }
    }

    /**
     * Ask for a project's tabs again once the link is back. An empty list from before
     * the drop may only mean lpm was restarting, so until the Mac answers it reads as
     * loading rather than as a project with no tabs.
     */
    fun reloadTerminalsAfterReconnect(project: String) {
        mutable.update {
            val empty = it.terminals[project]?.isEmpty() == true
            if (empty) it.copy(terminals = it.terminals - project) else it
        }
        loadTerminals(project)
    }

    /**
     * Show a placeholder row until a list contains an id that wasn't there at request
     * time, or a timeout gives up (a run task that needs the Mac app open never
     * spawned one) and refreshes the list one last time. `onSpawn` is told about the
     * new terminal; any newer create intent replaces it.
     */
    fun markTerminalCreating(project: String, onSpawn: ((TerminalInfo) -> Unit)? = null) {
        spawnCallbacks.remove(project)
        creatingBaseline[project] = state.value.terminals[project].orEmpty().map { it.id }.toSet()
        mutable.update { it.copy(creatingTerminals = it.creatingTerminals + project) }
        creatingTimeout.arm(project, CREATING_TIMEOUT_MS) {
            mutable.update { it.copy(creatingTerminals = it.creatingTerminals - project) }
            creatingBaseline.remove(project)
            spawnCallbacks.remove(project)
            loadTerminals(project)
        }
        if (onSpawn != null) spawnCallbacks[project] = onSpawn
    }

    /**
     * Hide a closing tab. It stays filtered from incoming lists until the Mac's list
     * confirms it gone, or the wait in [awaitClosedTerminal] runs out.
     */
    internal fun hideClosingTerminal(project: String, id: String) {
        closingTerminals[project] = closingTerminals[project].orEmpty() + id
        mutable.update { s ->
            val list = s.terminals[project] ?: return@update s
            s.copy(terminals = s.terminals + (project to list.filterNot { it.id == id }))
        }
    }

    /**
     * Bring back a tab whose close was undone before it reached the Mac, in its old
     * place — unless a list meanwhile showed it gone for another reason.
     */
    internal fun unhideClosingTerminal(tab: TerminalInfo, index: Int) {
        val closing = closingTerminals[tab.project] ?: return
        if (tab.id !in closing) return
        val still = closing - tab.id
        if (still.isEmpty()) {
            closingTerminals.remove(tab.project)
        } else {
            closingTerminals[tab.project] =
                still
        }
        mutable.update { s ->
            val list = s.terminals[tab.project] ?: return@update s
            if (list.any { it.id == tab.id }) return@update s
            val restored = list.toMutableList().apply { add(index.coerceAtMost(size), tab) }
            s.copy(terminals = s.terminals + (tab.project to restored))
        }
    }

    /**
     * The close went to the Mac: per-terminal state elsewhere can go, and the list
     * gets a while to confirm; then a reload shows the tab again if the close failed.
     */
    internal fun awaitClosedTerminal(project: String, id: String) {
        closed.tryEmit(id)
        closingTimeout.arm(id, CLOSING_TIMEOUT_MS) {
            val closing = closingTerminals[project] ?: return@arm
            if (id !in closing) return@arm
            val still = closing - id
            closingTerminals[project] = still
            if (still.isEmpty()) closingTerminals.remove(project)
            loadTerminals(project)
        }
        reloadTerminalsSoon(project)
    }

    /** The undo window of [PendingTabClose]. */
    internal val tabCloseWindow = UndoWindow(session.scope)

    internal fun setPendingTabClose(pending: PendingTabClose?) {
        mutable.update { it.copy(pendingTabClose = pending) }
    }

    internal fun setAccountMove(id: String, account: String?) {
        mutable.update {
            it.copy(
                accountMoves = if (account == null) {
                    it.accountMoves - id
                } else {
                    it.accountMoves + (id to account)
                }
            )
        }
    }

    internal fun setLimitStopDismissed(id: String, stop: LimitStop) {
        mutable.update { it.copy(dismissedLimitStops = it.dismissedLimitStops + (id to stop)) }
    }

    internal fun setCtrlHeld(id: String?) {
        mutable.update { it.copy(ctrlHeld = id) }
    }

    override fun flushPending() = finishPendingTabClose()

    fun renameTerminal(project: String, id: String, label: String) {
        client?.renameTerminal(project, id, label)
        reloadTerminalsSoon(project)
    }

    fun pinTerminal(project: String, id: String) {
        client?.pinTerminal(project, id)
        reloadTerminalsSoon(project)
    }

    /** The Mac runs ended terminals again in their tabs (`restartTerminal`). */
    val canRestartTerminals: Boolean
        get() = client?.hostFeatures?.contains(LpmClient.RESTART_TERMINAL_FEATURE) == true

    /** Run an ended terminal again in its tab, as the desktop does; [restoredTab] finds it. */
    fun restartTerminal(terminal: TerminalInfo) {
        if (!canRestartTerminals || terminal.id !in state.value.endedTerminals) return
        mutable.update { it.restarting(terminal.id, true) }
        client?.restartTerminal(terminal.project, terminal.id)
        reloadTerminalsSoon(terminal.project)
    }

    /** A restart whose tab never showed up: offer it again. */
    fun restartLapsed(id: String) = mutable.update { it.restarting(id, false) }

    /**
     * Reorder a project's tabs, applied at once so the list doesn't snap back before
     * the desktop echoes it (its terminals push is in tab-tree order).
     */
    fun reorderTerminals(project: String, order: List<String>) {
        mutable.update { s ->
            val list = s.terminals[project] ?: return@update s
            val byId = list.distinctBy { it.id }.associateBy { it.id }
            val reordered = order.mapNotNull { byId[it] }
            if (reordered.size != list.size) return@update s
            s.copy(terminals = s.terminals + (project to reordered))
        }
        client?.reorderTerminals(project, order)
        // The desktop keeps each pane's pinned tabs first, so it can settle on another
        // order than this one, or on the one it had.
        session.scope.launch {
            delay(REORDER_SETTLE_MS)
            loadTerminals(project)
        }
    }

    /**
     * The desktop creates a terminal and types its command asynchronously (it waits
     * for the shell prompt to settle), so poll the list until it shows up.
     */
    fun reloadTerminalsSoon(project: String) {
        for (delayMs in RELOAD_DELAYS_MS) {
            session.scope.launch {
                delay(delayMs)
                loadTerminals(project)
            }
        }
    }

    fun loadSlash(id: String, project: String) {
        client?.requestSlash(id, project)
    }

    fun loadMentions(project: String) {
        client?.requestMentions(project)
    }

    fun loadHistory(project: String, q: String = "") {
        client?.requestHistory(project, q)
    }

    /** [draft] is the saved draft the prompt was opened from, which this message then is. */
    fun recordHistory(
        project: String,
        id: String,
        label: String,
        text: String,
        draft: String? = null
    ) {
        client?.recordHistory(project, id, label, text, draft)
    }

    private class QueuedPrompt(val text: String, val onTaken: () -> Unit)

    private companion object {
        const val CREATING_TIMEOUT_MS = 14_000L
        const val KNOWN_TABS_TIMEOUT_MS = 8_000L
        const val CLOSING_TIMEOUT_MS = 10_000L
        const val CLOSED_BUFFER = 16
        const val QUEUED_PROMPT_DELAY_MS = 500L
        val RELOAD_DELAYS_MS = listOf(600L, 1_500L, 3_000L, 5_000L, 8_000L, 12_000L)
        const val REORDER_SETTLE_MS = 1_500L
    }
}

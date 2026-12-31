package cx.lpm.mobile.core.data.conversation

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.keepConversation
import cx.lpm.mobile.core.data.client.makeAnswerVideo
import cx.lpm.mobile.core.data.client.pinConversation
import cx.lpm.mobile.core.data.client.remakeAnswerVideo
import cx.lpm.mobile.core.data.client.removeAnswerVideo
import cx.lpm.mobile.core.data.client.requestConversationDetail
import cx.lpm.mobile.core.data.client.requestConversationImage
import cx.lpm.mobile.core.data.client.requestConversationPage
import cx.lpm.mobile.core.data.client.rewindAgent
import cx.lpm.mobile.core.data.client.setAgentMode
import cx.lpm.mobile.core.data.client.unpinConversation
import cx.lpm.mobile.core.data.client.unwatchConversation
import cx.lpm.mobile.core.data.client.watchConversation
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacAnswer
import cx.lpm.mobile.core.data.session.MacRequests
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.terminals.TerminalsState
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.AnswerVideoDepth
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationPart
import cx.lpm.mobile.core.model.ConversationRewind
import cx.lpm.mobile.core.model.OpenAgent
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.VideoQuality
import cx.lpm.mobile.core.model.agentRow
import cx.lpm.mobile.core.model.splitConversationKey
import cx.lpm.mobile.core.protocol.AnswerVideosReply
import cx.lpm.mobile.core.protocol.ConversationDetailReply
import cx.lpm.mobile.core.protocol.ConversationImageReply
import cx.lpm.mobile.core.protocol.ConversationPageReply
import cx.lpm.mobile.core.protocol.ConversationPinsReply
import cx.lpm.mobile.core.protocol.Inbound
import java.util.UUID
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

private val READABLE = setOf("claude", "codex")

/**
 * Whether the screen of [terminal] can show its conversation: an agent's whose
 * transcript the Mac reads. An SSH project's is on its server, and another computer's
 * tab keeps its own. An OpenCode tab has one once its Mac lists it with a conversation:
 * OpenCode 1 never says which it runs.
 */
fun MacSession.offersConversation(
    terminals: TerminalsState,
    project: Project?,
    terminal: String
): Boolean {
    val reads = client?.hostFeatures?.contains(LpmClient.AGENT_CONVERSATION_FEATURE) == true
    if (!reads || project == null || project.isRemote) return false
    val tab = terminals.terminals[project.name]?.firstOrNull { it.id == terminal } ?: return false
    val reported = tab.cli == "opencode" && tab.canContinueIn
    return (tab.cli in READABLE || reported) && !tab.remote
}

/**
 * The conversations of agent tabs (iOS `ConversationStore`): pushed by the Mac while a
 * tab's Conversation view is on screen, and kept while the app runs so going back to
 * it shows what was there.
 */
class ConversationStore(private val session: MacSession) : SessionStore {
    private val mutable = MutableStateFlow(ConversationState())
    val state: StateFlow<ConversationState> = mutable.asStateFlow()

    /** The terminals on screen: their project, and how many screens show each. */
    private val watched = mutableMapOf<String, Watch>()

    /**
     * The terminals whose list was read since they came on screen: only that one says what
     * became of a prompt.
     */
    private val upToDate = mutableSetOf<String>()

    /** The terminals whose prompts are being looked for further back. */
    private val settlingBack = mutableSetOf<String>()

    /** The prompts given their time to show up. */
    private val lapsing = mutableSetOf<String>()
    private val pages = MacRequests<ConversationPageReply>(REQUEST_TIMEOUT_MS)
    private val pins = MacRequests<ConversationPinsReply>(REQUEST_TIMEOUT_MS)
    private val videos = MacRequests<AnswerVideosReply>(REQUEST_TIMEOUT_MS)
    private val modes = MacRequests<Inbound.AgentMode>(REQUEST_TIMEOUT_MS)
    private val parts = MacRequests<ConversationDetailReply>(REQUEST_TIMEOUT_MS)
    private val pictures = MacRequests<ConversationImageReply>(IMAGE_TIMEOUT_MS)
    private val rewinds = MacRequests<Rewound>(REWIND_TIMEOUT_MS)

    private val wholes = ConversationWholes()

    /** Where each tab's reader got to. */
    val seen = ConversationSeen(session.preferences)

    private data class Watch(val project: String, val screens: Int)

    private val client: LpmClient? get() = session.client

    /** The Mac reads the agents Claude sends off, so their own chats open here. */
    val showsAgents: Boolean
        get() = client?.hostFeatures?.contains(LpmClient.CONVERSATION_AGENTS_FEATURE) == true

    /** Shows [agent]'s own chat over [terminal]'s; null goes back. */
    fun openAgent(terminal: String, agent: OpenAgent?) = mutable.update {
        when {
            it.openAgents[terminal] == agent -> it
            agent == null -> it.copy(openAgents = it.openAgents - terminal)
            else -> it.copy(openAgents = it.openAgents + (terminal to agent))
        }
    }

    fun foldTray(terminal: String, folded: Boolean) = mutable.update {
        it.copy(foldedTrays = if (folded) it.foldedTrays + terminal else it.foldedTrays - terminal)
    }

    /** The Mac sends the images attached to prompts. */
    val showsImages: Boolean
        get() = client?.hostFeatures?.contains(LpmClient.CONVERSATION_IMAGES_FEATURE) == true

    override fun wire(client: LpmClient) {
        client.onConversation = { update ->
            if (update.id.isNotEmpty()) {
                edit(update.key) { it.with(update) }
                if (update.error == null) arrived(update.key, whole = update.reset)
                if (update.error == null && update.agent == null) {
                    seen.arrived(update.id, state.value.lists[update.id]?.items?.lastOrNull()?.id)
                }
            }
        }
        client.onConversationPage = { pages.deliver(it.reqId, it) }
        client.onConversationPins = { pins.deliver(it.reqId, it) }
        client.onAnswerVideos = { videos.deliver(it.reqId, it) }
        client.onAgentMode = { modes.deliver(it.reqId, it) }
        client.onConversationDetail = { parts.deliver(it.reqId, it) }
        client.onConversationImage = { pictures.deliver(it.reqId, it) }
        client.onRewindAgent = { rewinds.deliver(it.reqId, Rewound.of(it)) }
        session.store<TerminalsStore>().onSubmitted = ::noteSent
    }

    override fun reset() {
        mutable.value = ConversationState()
        upToDate.clear()
        wholes.clear()
        failRequests()
    }

    /** The Mac forgets a dropped connection's watch. */
    override fun onReady(client: LpmClient) {
        watched.forEach { (key, watch) ->
            val (id, agent) = splitConversationKey(key)
            client.watchConversation(id, watch.project, agent)
        }
    }

    override fun onConnectionReset() {
        upToDate.clear()
        mutable.update { s ->
            s.copy(
                lists = s.lists.mapValues { (_, list) -> list.copy(loadingEarlier = false) },
                details = s.details.mapValues { (_, detail) ->
                    detail.takeUnless { it == ConversationDetail.Loading }
                        ?: ConversationDetail.Failed(DISCONNECTED)
                },
                images = s.images.mapValues { (_, image) ->
                    image.takeUnless { it == ConversationImage.Loading }
                        ?: ConversationImage.Failed(DISCONNECTED)
                }
            )
        }
        failRequests()
    }

    private fun failRequests() {
        pages.failAll()
        pins.failAll()
        videos.failAll()
        modes.failAll()
        parts.failAll()
        pictures.failAll()
        rewinds.failAll()
    }

    /** The Mac can have a tab running [cli] rewind: it's Claude Code. */
    fun canRewind(cli: String): Boolean =
        cli == "claude" && client?.hostFeatures?.contains(LpmClient.REWIND_AGENT_FEATURE) == true

    /**
     * Has Claude Code go back to before [plan]'s prompt ([code]: its files too; [stop]:
     * stopping a turn at work first); null when it did, else what went wrong. Files that
     * couldn't go back with it are said over the tab.
     */
    suspend fun rewind(
        terminal: String,
        project: String,
        plan: ConversationRewind.Plan,
        code: Boolean,
        stop: Boolean = false
    ): String? {
        val client = client ?: return DISCONNECTED
        return when (
            val answer = rewinds.ask(if (stop) STOP_REWIND_TIMEOUT_MS else REWIND_TIMEOUT_MS) {
                client.rewindAgent(project, terminal, plan, code, it, stop)
            }
        ) {
            is MacAnswer.Reply -> answer.value.error.also {
                val (_, undo, stayed) = answer.value
                val undoTurns = session.stores.filterIsInstance<UndoTurnStore>().singleOrNull()
                when {
                    it != null -> Unit
                    stayed != null -> undoTurns?.filesStayed(terminal, stayed)
                    undo != null -> undoTurns?.rewound(terminal, undo, resend = stop)
                }
            }

            is MacAnswer.None -> answer.why.message
        }
    }

    /**
     * A screen showing the conversation came up; [unwatch] when it goes. [terminal] is a
     * [cx.lpm.mobile.core.model.conversationKey], so a subagent's own conversation too.
     */
    fun watch(terminal: String, project: String) {
        watched[terminal] = Watch(project, (watched[terminal]?.screens ?: 0) + 1)
        val (id, agent) = splitConversationKey(terminal)
        client?.watchConversation(id, project, agent)
    }

    fun unwatch(terminal: String) {
        val watch = watched[terminal] ?: return
        if (watch.screens > 1) {
            watched[terminal] = watch.copy(screens = watch.screens - 1)
        } else {
            watched.remove(terminal)
            upToDate.remove(terminal)
            val (id, agent) = splitConversationKey(terminal)
            client?.unwatchConversation(id, agent)
            // No frame says any more when it's over.
            val list = state.value.lists[terminal]
            if (list?.held != null || list?.mode != null) {
                edit(terminal) { it.copy(held = null, mode = null) }
            }
        }
    }

    /** A frame came in, a [whole] list or what changed. */
    private fun arrived(terminal: String, whole: Boolean) {
        if (whole) sayKept(terminal)
        val project = watched[terminal]?.project ?: return
        upToDate += terminal
        if (!whole) return
        state.value.lists[terminal]?.sending.orEmpty().filter { it.delivered }
            .forEach { giveTime(terminal, project, it) }
        settleBack(terminal, project)
    }

    /**
     * Reads what came in between where a chat's prompts were last settled and its list, which
     * has only the newest entries as it's sent whole.
     */
    private fun settleBack(terminal: String, project: String) {
        val gap = state.value.lists[terminal]?.gap ?: return
        // What's left on its way may need no more than the list has.
        edit(terminal) { it.settledAfter(gap) }
        val list = state.value.lists[terminal]?.takeIf { it.gap != null } ?: return
        val first = list.items.firstOrNull()?.id ?: return
        if (!settlingBack.add(terminal)) return
        session.scope.launch {
            val back = entriesBack(terminal, project, first, sought = list.predatesSent(gap))
            settlingBack -= terminal
            val now = state.value.lists[terminal]
            if (back == null || now == null) return@launch
            val settled = now.settledReading(back.items, first)
            if (settled != null) edit(terminal) { settled } else settleBack(terminal, project)
        }
    }

    /** The entries [terminal]'s list holds from before the Mac's are kept current too. */
    private fun sayKept(terminal: String) {
        val kept = state.value.lists[terminal]?.kept ?: return
        val (id, agent) = splitConversationKey(terminal)
        client?.keepConversation(id, kept, agent)
        edit(terminal) { it.copy(start = kept.from) }
    }

    fun loadEarlier(terminal: String, project: String) {
        val list = state.value.lists[terminal] ?: return
        val first = list.items.firstOrNull() ?: return
        val client = client ?: return
        if (!list.more || list.loadingEarlier) return
        edit(terminal) { it.copy(loadingEarlier = true) }
        session.scope.launch {
            val reply = pages.request {
                val (id, agent) = splitConversationKey(terminal)
                client.requestConversationPage(id, project, first.id, it, agent)
            }
            val page = reply?.page
            if (state.value.lists[terminal]?.loadingEarlier != true) return@launch
            edit(terminal) { list ->
                // Only what still goes before the list as it is now.
                if (page == null || list.items.firstOrNull()?.id != first.id) {
                    list.copy(loadingEarlier = false)
                } else {
                    list.copy(
                        items = page.items + list.items,
                        more = page.more,
                        loadingEarlier = false
                    )
                }
            }
            sayKept(terminal)
        }
    }

    /**
     * Loads everything back to the entry [id]; false when it couldn't. The Mac answers with
     * as many as fit at once, so one far back takes a few, put together before the list has
     * them.
     */
    suspend fun loadBack(terminal: String, project: String, id: String): Boolean {
        val first = state.value.lists[terminal]?.items?.firstOrNull()?.id ?: return false
        val (found, more) = entriesBack(terminal, project, first, until = id) { it.id == id }
            ?: return false
        edit(terminal) { list ->
            // What was scrolled back to meanwhile is in both.
            val known = list.items.mapTo(HashSet()) { it.id }
            val added = found.filterNot { it.id in known }
            when {
                first !in known -> list
                added.isEmpty() && list.items.first().id != first -> list
                else -> list.copy(items = added + list.items, more = more)
            }
        }
        sayKept(terminal)
        return state.value.lists[terminal]?.items.orEmpty().any { it.id == id }
    }

    private data class EntriesBack(val items: List<ConversationItem>, val more: Boolean)

    /**
     * The entries before [first], back past the nearest [sought] one; null when they couldn't
     * be read. With [until], the Mac knows which it is, and sends as many as fit at once.
     */
    private suspend fun entriesBack(
        terminal: String,
        project: String,
        first: String,
        until: String? = null,
        sought: (ConversationItem) -> Boolean
    ): EntriesBack? {
        val client = client ?: return null
        val (tab, agent) = splitConversationKey(terminal)
        var found = emptyList<ConversationItem>()
        var before = first
        var more = true
        while (more && found.none(sought)) {
            val page = pages.request {
                client.requestConversationPage(tab, project, before, it, agent, until)
            }?.page ?: return null
            found = page.items + found
            more = page.more
            before = page.items.firstOrNull()?.id ?: break
        }
        return EntriesBack(found, more)
    }

    /** Pins a message, for every device; what went wrong, or null. */
    suspend fun pin(
        terminal: String,
        project: String,
        item: String,
        at: Long?,
        text: String
    ): String? = changePins(terminal) { client, reqId ->
        client.pinConversation(terminal, project, item, at, text, reqId)
    }

    suspend fun unpin(terminal: String, project: String, item: String): String? =
        changePins(terminal) { client, reqId ->
            client.unpinConversation(terminal, project, item, reqId)
        }

    private suspend fun changePins(
        terminal: String,
        send: (client: LpmClient, reqId: String) -> Unit
    ): String? {
        val client = client ?: return DISCONNECTED
        return when (val answer = pins.ask { send(client, it) }) {
            is MacAnswer.Reply -> {
                answer.value.pins?.let { kept -> edit(terminal) { it.copy(pins = kept) } }
                answer.value.error
            }

            is MacAnswer.None -> answer.why.message
        }
    }

    /** Has the Mac make a video of an answer, in place of its last; what went wrong, or null. */
    suspend fun makeVideo(
        terminal: String,
        project: String,
        item: String,
        depth: AnswerVideoDepth,
        quality: VideoQuality?
    ): String? = changeVideos(terminal) { client, reqId ->
        client.makeAnswerVideo(terminal, project, item, depth, quality, reqId)
    }

    /** Has the Mac make a finished video again at another quality, as it is otherwise. */
    suspend fun remakeVideo(
        terminal: String,
        project: String,
        video: String,
        quality: VideoQuality
    ): String? = changeVideos(terminal) { client, reqId ->
        client.remakeAnswerVideo(terminal, project, video, quality, reqId)
    }

    /** Takes a video away, or stops one on its way; what went wrong, or null. */
    suspend fun removeVideo(terminal: String, video: String): String? =
        changeVideos(terminal) { client, reqId -> client.removeAnswerVideo(terminal, video, reqId) }

    private suspend fun changeVideos(
        terminal: String,
        send: (client: LpmClient, reqId: String) -> Unit
    ): String? {
        val client = client ?: return DISCONNECTED
        return when (val answer = videos.ask { send(client, it) }) {
            is MacAnswer.Reply -> {
                answer.value.videos?.let { made -> edit(terminal) { it.copy(videos = made) } }
                answer.value.error
            }

            is MacAnswer.None -> answer.why.message
        }
    }

    /** Switches the agent to [mode]; what went wrong, or null. */
    suspend fun setMode(terminal: String, project: String, mode: String): String? {
        val client = client ?: return DISCONNECTED
        return when (
            val answer = modes.ask { client.setAgentMode(project, terminal, mode, it) }
        ) {
            is MacAnswer.Reply -> {
                val now = answer.value.mode
                if (now != null && terminal in watched) edit(terminal) { it.copy(mode = now) }
                answer.value.error
            }

            is MacAnswer.None -> answer.why.message
        }
    }

    /** What an opened call shows: asked for again once it ends, when it has more to show. */
    fun loadDetail(terminal: String, project: String, item: ConversationItem) {
        val key = detailKey(terminal, item)
        when (state.value.details[key]) {
            ConversationDetail.Loading, is ConversationDetail.Parts -> return
            is ConversationDetail.Failed, null -> Unit
        }
        val client = client ?: return
        setDetail(key, ConversationDetail.Loading)
        session.scope.launch {
            val reply = requestParts(client, terminal, project, item)
            if (state.value.details[key] != ConversationDetail.Loading) return@launch
            val loaded = reply?.parts?.let(ConversationDetail::Parts)
            if (loaded == null) {
                setDetail(key, ConversationDetail.Failed(reply?.error ?: TIMED_OUT))
                return@launch
            }
            mutable.update {
                it.copy(
                    details = it.details + (key to loaded),
                    held = it.held + (heldKey(terminal, item) to loaded)
                )
            }
        }
    }

    /**
     * All of what [item] was given and returned, however long, shown in place of the cut
     * parts with [show]; null when it couldn't be read.
     */
    suspend fun loadWhole(
        terminal: String,
        project: String,
        item: ConversationItem,
        show: Boolean
    ): List<ConversationPart>? {
        val client = client ?: return null
        val whole = requestParts(client, terminal, project, item, whole = true)?.parts
            ?: return null
        if (show) {
            val key = detailKey(terminal, item)
            val cut = state.value.details[key] as? ConversationDetail.Parts
            setDetail(key, ConversationDetail.Parts(whole))
            if (cut != null) {
                wholes.keep(key, cut)?.let { (old, parts) -> setDetail(old, parts) }
            }
        }
        return whole
    }

    private suspend fun requestParts(
        client: LpmClient,
        terminal: String,
        project: String,
        item: ConversationItem,
        whole: Boolean = false
    ): ConversationDetailReply? = parts.request {
        val (id, agent) = splitConversationKey(terminal)
        client.requestConversationDetail(id, project, item.id, it, agent, whole)
    }

    /** All the prompt [item] says, to copy or send again; null when it couldn't be read. */
    suspend fun readWholePrompt(
        terminal: String,
        project: String,
        item: ConversationItem
    ): String? {
        wholePrompt(state.value.held, terminal, item)?.let { return it }
        val client = client ?: return null
        val reply = requestParts(client, terminal, project, item)
        val loaded = reply?.parts?.takeIf { !it.firstOrNull()?.text.isNullOrEmpty() } ?: return null
        mutable.update {
            it.copy(held = it.held + (heldKey(terminal, item) to ConversationDetail.Parts(loaded)))
        }
        return loaded.first().text
    }

    /** Image [index] of the prompt [item], fetched once as it shows (again after a failure). */
    fun loadImage(terminal: String, project: String, item: String, index: Int) {
        val key = imageKey(terminal, item, index)
        when (state.value.images[key]) {
            ConversationImage.Loading, is ConversationImage.Loaded -> return
            is ConversationImage.Failed, null -> Unit
        }
        val client = client ?: return
        setImage(key, ConversationImage.Loading)
        session.scope.launch {
            val answer = pictures.ask {
                val (id, agent) = splitConversationKey(terminal)
                client.requestConversationImage(id, project, item, index, it, agent)
            }
            if (state.value.images[key] != ConversationImage.Loading) return@launch
            val reply = (answer as? MacAnswer.Reply)?.value
            val data = reply?.data
            setImage(
                key,
                when {
                    data != null -> ConversationImage.Loaded(data)
                    reply != null -> ConversationImage.Failed(reply.error ?: IMAGE_FAILED)
                    else -> ConversationImage.Failed((answer as MacAnswer.None).why.message)
                }
            )
        }
    }

    /** Image [index] of the prompt [item], whole, to attach again; null when it can't be had. */
    suspend fun imageData(terminal: String, project: String, item: String, index: Int): ByteArray? {
        val shown = state.value.images[imageKey(terminal, item, index)]
        if (shown is ConversationImage.Loaded) return shown.data
        val client = client ?: return null
        val answer = pictures.ask {
            val (id, agent) = splitConversationKey(terminal)
            client.requestConversationImage(id, project, item, index, it, agent)
        }
        return (answer as? MacAnswer.Reply)?.value?.data
    }

    /**
     * Shows a prompt sent from here until the transcript has it: an agent at work
     * takes it only once it gets to it. Past that it never reached the agent, and
     * says so until it's put away.
     */
    fun noteSent(terminal: String, text: String, stay: Boolean = false) {
        session.stores.filterIsInstance<StopAgentStore>().singleOrNull()?.stopped(terminal)
        val project = watched[terminal]?.project ?: return
        val prompt = text.trim().takeIf { it.isNotEmpty() } ?: return
        val busy = isWorking(project, terminal) &&
            state.value.lists[terminal]?.items?.isNotEmpty() == true
        val sent = PendingPrompt(
            UUID.randomUUID().toString(),
            prompt,
            queued = busy,
            stay = stay,
            at = System.currentTimeMillis(),
            after = state.value.lists[terminal]?.items?.newestSettled()
        )
        // Codex runs a command at once, even while it's at work.
        val pending = if (sent.command &&
            runsCodex(project, terminal)
        ) {
            sent.copy(queued = false)
        } else {
            sent
        }
        edit(terminal) { it.copy(sending = it.sending + pending) }
        if (pending.shell) return
        session.scope.launch {
            while (session.store<TerminalsStore>().isSubmitting(terminal)) delay(SUBMITTING_LOOK_MS)
            noteDelivered(terminal, pending.id)
            giveTime(terminal, project, pending)
        }
    }

    /**
     * Says a prompt never reached the agent once it had its time to show up, and all it can
     * have landed in is read. Off screen nothing says whether it did: it's given its time
     * again with the next whole list.
     */
    private fun giveTime(terminal: String, project: String, pending: PendingPrompt) {
        if (!pending.onItsWay || !lapsing.add(pending.id)) return
        session.scope.launch {
            do {
                delay(SENDING_LAPSE_MS)
                if (terminal in upToDate) settleBack(terminal, project)
            } while (terminal in upToDate &&
                (isWorking(project, terminal) || state.value.lists[terminal]?.gap != null)
            )
            lapsing -= pending.id
            if (terminal !in upToDate) return@launch
            val sending = state.value.lists[terminal]?.sending.orEmpty()
            if (sending.none { it.id == pending.id }) return@launch
            edit(terminal) { list ->
                list.copy(
                    sending = list.sending.map {
                        when {
                            it.id != pending.id || !it.onItsWay -> it
                            it.command -> it.copy(inTerminal = true)
                            else -> it.copy(failed = true)
                        }
                    }
                )
            }
        }
    }

    private fun noteDelivered(terminal: String, id: String) {
        if (state.value.lists[terminal]?.sending.orEmpty().none { it.id == id }) return
        edit(terminal) { list ->
            list.copy(
                sending = list.sending.map { if (it.id == id) it.copy(delivered = true) else it }
            )
        }
    }

    /** A prompt sent from here was held: a panel would have taken it as keys, a shell run it. */
    fun noteHeld(terminal: String, text: String, hold: PromptHold) {
        val held = state.value.lists[terminal]?.sending
            ?.firstOrNull { it.onItsWay && it.text == text.trim() } ?: return
        edit(terminal) { list ->
            list.copy(
                sending = list.sending.map {
                    if (it.id == held.id) it.copy(failed = true, heldBy = hold) else it
                }
            )
        }
    }

    /** Puts away a prompt that didn't reach the agent. */
    fun dismissSending(terminal: String, id: String) {
        if (state.value.lists[terminal] == null) return
        edit(terminal) { list -> list.copy(sending = list.sending.filterNot { it.id == id }) }
    }

    /** Puts away a prompt the agent handed back. */
    fun dropSending(terminal: String, text: String) {
        if (state.value.lists[terminal] == null) return
        edit(terminal) { list -> list.copy(sending = list.sending.filterNot { it.text == text }) }
    }

    private fun isWorking(project: String, terminal: String): Boolean {
        val shown = session.store<ProjectsStore>().state.value.project(project) ?: return false
        return agentRow(shown, terminal, now = 0)?.state == AgentState.Working
    }

    private fun runsCodex(project: String, terminal: String): Boolean =
        session.store<TerminalsStore>().state.value.terminals[project].orEmpty()
            .any { it.id == terminal && it.cli == "codex" }

    private fun edit(terminal: String, change: (ConversationList) -> ConversationList) =
        mutable.update { s ->
            val next = change(s.lists[terminal] ?: ConversationList())
            s.copy(lists = s.lists + (terminal to next))
        }

    private fun setDetail(key: String, detail: ConversationDetail) =
        mutable.update { it.copy(details = it.details + (key to detail)) }

    private fun setImage(key: String, image: ConversationImage) =
        mutable.update { it.copy(images = it.images + (key to image)) }

    companion object {
        private const val REQUEST_TIMEOUT_MS = 20_000L
        private const val IMAGE_TIMEOUT_MS = 30_000L

        // The Mac walks Claude's list a row at a time, reading the screen as it goes. Longer
        // than the slowest one takes it (remote/rewind.rs): given up on here, it would still
        // go ahead there.
        private const val REWIND_TIMEOUT_MS = 90_000L

        // Stopping a turn first can take the Mac up to 15s more.
        private const val STOP_REWIND_TIMEOUT_MS = 110_000L

        private const val IMAGE_FAILED = "Couldn't load the image."

        // How long a prompt sent to an agent that isn't working may take to show up.
        private const val SENDING_LAPSE_MS = 12_000L

        // How often a send is looked at until it's in the terminal.
        private const val SUBMITTING_LOOK_MS = 500L
        private const val TIMED_OUT = "The Mac didn't answer in time."
        private const val DISCONNECTED = "Lost the connection to the Mac."

        /** A call that finishes has more to show than it did. */
        fun detailKey(terminal: String, item: ConversationItem): String =
            "$terminal/${item.id}/${item.tool?.state}"

        /**
         * What [item] shows. While what it has now is read, or before it's asked for, the
         * parts it showed last, so a step that moves on doesn't fold to a spinner; what it
         * has now, or why that couldn't be read, once it's in.
         */
        fun detail(
            details: Map<String, ConversationDetail>,
            held: Map<String, ConversationDetail.Parts>,
            terminal: String,
            item: ConversationItem
        ): ConversationDetail? = when (val found = details[detailKey(terminal, item)]) {
            ConversationDetail.Loading, null -> held[heldKey(terminal, item)] ?: found
            is ConversationDetail.Parts, is ConversationDetail.Failed -> found
        }

        /** All [item] says, once read: the list has only the start of a long prompt. */
        fun wholePrompt(
            held: Map<String, ConversationDetail.Parts>,
            terminal: String,
            item: ConversationItem
        ): String? = if (item.cut) {
            held[heldKey(terminal, item)]?.parts?.firstOrNull()?.text
        } else {
            item.prompt
        }

        private fun heldKey(terminal: String, item: ConversationItem) = "$terminal/${item.id}"

        fun imageKey(terminal: String, item: String, index: Int): String = "$terminal/$item/$index"
    }
}

/**
 * What the Mac said about a rewind: a null [error] when Claude went back, with the copy that
 * brings the files back when lpm put them back, or why they [stayed].
 */
private data class Rewound(val error: String?, val undo: String?, val stayed: String?) {
    companion object {
        private const val STAYED = "Claude went back, but lpm couldn't put the files back."

        /** An older Mac says the files stayed as if Claude hadn't gone back either. */
        fun of(reply: Inbound.RewindAgent): Rewound {
            val said = reply.filesError ?: reply.error?.takeIf { it.startsWith(STAYED) }
            return Rewound(
                error = reply.error.takeIf { said == null },
                undo = reply.undo,
                stayed = said?.removePrefix(STAYED)?.trim()
            )
        }
    }
}

package cx.lpm.mobile.core.data.tabshare

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.shareEdit
import cx.lpm.mobile.core.data.client.shareTab
import cx.lpm.mobile.core.data.client.tabShares
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.Haptic
import cx.lpm.mobile.core.model.HapticCue
import cx.lpm.mobile.core.model.ShareGuest
import cx.lpm.mobile.core.model.ShareKnock
import cx.lpm.mobile.core.model.ShareWaiting
import cx.lpm.mobile.core.model.TabShare
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.model.next
import cx.lpm.mobile.core.protocol.TabShareInbound
import java.time.Clock
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObjectBuilder
import kotlinx.serialization.json.put

/** A link for the open sheet to put on the clipboard, [seq] telling two copies apart. */
data class ShareCopy(val link: String, val seq: Int)

data class TabShareState(
    val shares: List<TabShare> = emptyList(),
    /** The Mac shares tabs (`tabShare`). */
    val available: Boolean = false,
    /** Changes on their way to the Mac. */
    val pending: Int = 0,
    val error: String? = null,
    /**
     * The share Stop Sharing was tapped on, until the Mac says it ended. Asked for again
     * on every reconnect: a request on a dropped link may never arrive.
     */
    val stopping: TabShare? = null,
    /** The tab whose link was just put on the clipboard. */
    val copied: String? = null,
    val copy: ShareCopy? = null,
    /** The tab whose Share sheet is open: the people at its door show there, not as cards. */
    val openTerminal: String? = null,
    /** When this phone last heard each guest type, by its own clock. */
    val typedAt: Map<String, Long> = emptyMap(),
    /** Cards swiped away here; those people keep waiting in the Share sheet. */
    val later: Set<String> = emptySet(),
    val feedback: HapticCue? = null
) {
    val busy: Boolean get() = pending > 0

    fun share(terminal: String): TabShare? = shares.firstOrNull { it.terminalId == terminal }

    fun typingNow(guest: ShareGuest, now: Long): Boolean {
        val at = typedAt[guest.id] ?: return false
        return guest.connected && now - at < TYPING_FOR_MS
    }

    /**
     * Someone waiting or asking to type, oldest share first, then waiting before asking,
     * as the desktop's corner cards come.
     */
    val knocks: List<ShareKnock>
        get() = shares.flatMap { s ->
            if (s.terminalId == openTerminal) {
                emptyList()
            } else {
                s.waiting.map { ShareKnock.Join(s, it) } +
                    s.guests.filter { it.asked }.map { ShareKnock.Ask(s, it) }
            }
        }.filter { it.id !in later }

    val shownKnock: ShareKnock? get() = knocks.firstOrNull()

    companion object {
        const val TYPING_FOR_MS = 5_000L
    }
}

/**
 * The tabs the session's Mac shares with other people, and the phone's changes to them
 * (iOS `TabShareStore`). The Mac owns the shares and pushes them whenever they change;
 * this mirrors them, so a share made on the desktop shows here and one made here shows
 * there.
 */
class TabShareStore(private val session: MacSession, private val clock: Clock) : SessionStore {
    private val mutable = MutableStateFlow(TabShareState())
    val state: StateFlow<TabShareState> = mutable.asStateFlow()
    private var copyWhenMade: String? = null
    private var copiedClear: Job? = null

    override fun wire(client: LpmClient) {
        client.onTabShares = { frame ->
            if (client === session.client) {
                when (frame) {
                    is TabShareInbound.Shares -> apply(frame.shares)
                    is TabShareInbound.Changed -> changed(frame.shares, frame.error)
                    is TabShareInbound.Typed -> typed(frame.guest)
                }
            }
        }
    }

    override fun reset() {
        copyWhenMade = null
        copiedClear?.cancel()
        mutable.value = TabShareState()
    }

    override fun onReady(client: LpmClient) {
        val available = client.hostFeatures.contains(LpmClient.TAB_SHARE_FEATURE)
        mutable.update { if (available) it.copy(available = true) else TabShareState() }
        if (!available) return
        client.tabShares()
        mutable.value.stopping?.let { edit(it, "stop") }
    }

    override fun onConnectionReset() {
        copyWhenMade = null
        mutable.update { it.copy(pending = 0, error = null) }
    }

    private fun apply(list: List<TabShare>) {
        val open = list.flatMap { s ->
            s.waiting.map { it.id } + s.guests.filter { it.asked }.map { "ask:${it.id}" }
        }.toSet()
        val here = list.flatMap { s -> s.guests.map { it.id } }.toSet()
        mutable.update {
            // A card put away for later comes back the next time that person asks.
            it.copy(
                shares = list,
                stopping = it.stopping?.takeIf { s -> list.any { open -> open.id == s.id } },
                later = it.later intersect open,
                typedAt = it.typedAt.filterKeys { id -> id in here }
            )
        }
    }

    private fun changed(list: List<TabShare>?, error: String?) {
        mutable.update { it.copy(pending = maxOf(0, it.pending - 1), error = error) }
        if (list == null) {
            copyWhenMade = null
            mutable.update { it.copy(stopping = null) }
            return
        }
        apply(list)
        val made = copyWhenMade?.let { mutable.value.share(it) } ?: return
        copyWhenMade = null
        copy(made)
    }

    private fun typed(guest: String) {
        mutable.update { it.copy(typedAt = it.typedAt + (guest to clock.millis())) }
    }

    /** The sheet for [terminal] opened or closed (null): its people show there, not as cards. */
    fun setOpen(terminal: String?) {
        mutable.update { it.copy(openTerminal = terminal) }
    }

    /**
     * Share [term] (opening its sheet does), its link going on the clipboard once the Mac
     * makes it, as the desktop's popover does.
     */
    fun start(term: TerminalInfo, project: String) {
        mutable.update { it.copy(error = null) }
        val client = session.client ?: return
        if (mutable.value.share(term.id) != null) return
        mutable.update { it.copy(pending = it.pending + 1) }
        copyWhenMade = term.id
        client.shareTab(project, term.id, term.label)
    }

    fun copy(share: TabShare) {
        mutable.update {
            it.copy(
                copied = share.terminalId,
                copy = ShareCopy(share.link, (it.copy?.seq ?: 0) + 1)
            )
        }
        copiedClear?.cancel()
        copiedClear = session.scope.launch {
            delay(COPIED_FOR_MS)
            mutable.update { it.copy(copied = null) }
        }
    }

    fun stop(share: TabShare) {
        mutable.update { it.copy(stopping = share) }
        // Off the link it waits for `onReady`, rather than being sent twice.
        if (session.state.value.isReady) edit(share, "stop")
    }

    fun setCanType(share: TabShare, canType: Boolean) =
        edit(share, "canType") { put("canType", canType) }

    /**
     * Let in, or deny, someone waiting. Let in, they may type as [canType] says, or else
     * as the share lets new people.
     */
    fun respond(share: TabShare, waiting: ShareWaiting, allow: Boolean, canType: Boolean? = null) {
        if (allow) mutable.update { it.copy(feedback = it.feedback.next(Haptic.Success)) }
        edit(share, "respond") {
            put("request", waiting.id)
            put("allow", allow)
            if (canType != null) put("canType", canType)
        }
    }

    fun setGuestCanType(share: TabShare, guest: ShareGuest, canType: Boolean) =
        edit(share, "guestCanType") {
            put("guest", guest.id)
            put("canType", canType)
        }

    fun declineAsk(share: TabShare, guest: ShareGuest) =
        edit(share, "declineAsk") { put("guest", guest.id) }

    fun removeGuest(share: TabShare, guest: ShareGuest) =
        edit(share, "removeGuest") { put("guest", guest.id) }

    fun takeKeyboards(share: TabShare) = edit(share, "takeKeyboards")

    fun setAside(knock: ShareKnock) {
        mutable.update { it.copy(later = it.later + knock.id) }
    }

    private fun edit(share: TabShare, op: String, fields: JsonObjectBuilder.() -> Unit = {}) {
        mutable.update { it.copy(error = null) }
        val client = session.client ?: return
        mutable.update { it.copy(pending = it.pending + 1) }
        client.shareEdit(share.id, op, fields)
    }

    private companion object {
        const val COPIED_FOR_MS = 2_400L
    }
}

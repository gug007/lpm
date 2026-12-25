package cx.lpm.mobile.core.data.machines

import cx.lpm.mobile.core.data.client.LpmClientFactory
import cx.lpm.mobile.core.data.di.ApplicationScope
import cx.lpm.mobile.core.data.link.HostProber
import cx.lpm.mobile.core.data.mac.CredentialStore
import cx.lpm.mobile.core.data.mac.MacRecord
import cx.lpm.mobile.core.data.mac.ThisDevice
import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.prefs.PreferenceKeys
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.MacWake
import cx.lpm.mobile.core.data.session.SessionState
import cx.lpm.mobile.core.model.MachineTrouble
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.RemoteMachine
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.flow.launchIn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.onEach
import kotlinx.coroutines.flow.onStart
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.transformLatest
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull

/** A saved machine's projects as last listed, and how its link is doing. */
data class MachineFeed(
    val projects: List<Project>? = null,
    val state: State = State.Connecting,
    /** Didn't answer the last time it was tried, and hasn't since. */
    val away: Boolean = false,
    /** Why, as the link put it. */
    val failure: String? = null
) {
    enum class State { Connecting, Ready, Offline }

    fun answered(): MachineFeed = copy(away = false, failure = null)
}

/** What a saved machine's section says under its name until it has listed its projects. */
enum class MachineFeedNote { Connecting }

/**
 * The machines ticked in the title menu and the ones cleared there; [showedAll] is
 * Show All Machines as it was left before there were ticks.
 */
data class MachineChoices(
    val ticked: Set<String> = emptySet(),
    val cleared: Set<String> = emptySet(),
    val showedAll: Boolean = false
) {
    /**
     * Whether the list shows a saved machine: the live Mac always, then what the menu
     * ticked or cleared. One never touched there shows as it did before there was a
     * choice: the machines the live Mac lists ([own]), and the rest where Show All
     * Machines was on.
     */
    fun shows(mac: MacRecord, s: SessionState, own: List<MachineSection>): Boolean = when {
        mac.localId == s.activeMacId || mac.localId in ticked -> true
        mac.localId in cleared -> false
        else -> own.any { it.record?.localId == mac.localId } || (showedAll && mac.via == null)
    }

    fun with(macId: String, shown: Boolean): MachineChoices = if (shown) {
        copy(ticked = ticked + macId, cleared = cleared - macId)
    } else {
        copy(ticked = ticked - macId, cleared = cleared + macId)
    }
}

/**
 * Choosing the machines the projects list shows (iOS `PairedMachineFeeds` +
 * `AppModel+AllMachines`): the title menu ticks them, and each ticked one lists as a
 * section, the live Mac's own machines in their slots and the others saved on this
 * phone under them, kept connected while the projects list is on screen. A link only reads the
 * project list: it subscribes to no terminal and takes control of nothing, and it
 * tells its Mac the phone is away, so that Mac still sends its notifications. Their
 * projects open as machine visits.
 */
@Singleton
class PairedMachineFeeds @Inject constructor(
    private val session: MacSession,
    private val prefs: AppPreferences,
    private val credentials: CredentialStore,
    clients: LpmClientFactory,
    prober: HostProber,
    device: ThisDevice,
    @param:ApplicationScope private val scope: CoroutineScope
) {
    private val env = FeedLinkEnvironment(scope, clients, prober, credentials, device.name)
    private val importer: MachineImporter = session.store()
    private val away = importer.away
    private val links = mutableMapOf<String, MachineFeedLink>()
    private val mutableFeeds = MutableStateFlow<Map<String, MachineFeed>>(emptyMap())
    private val listsUp = MutableStateFlow(0)

    /** Whether a projects list is on screen, held for a grace after the last one goes. */
    @OptIn(ExperimentalCoroutinesApi::class)
    private val listShown: Flow<Boolean> = listsUp.map { it > 0 }
        .distinctUntilChanged()
        .transformLatest { shown ->
            if (!shown) delay(LEAVE_GRACE_MS)
            emit(shown)
        }
        .onStart { emit(false) }
        .distinctUntilChanged()

    /** Saved machine localId → its feed, while it's listed. */
    val feeds: StateFlow<Map<String, MachineFeed>> = mutableFeeds.asStateFlow()

    val choices: StateFlow<MachineChoices> = prefs.data
        .map { readChoices() }
        .distinctUntilChanged()
        .stateIn(scope, SharingStarted.Eagerly, readChoices())

    /** The saved machines the list shows, the live Mac among them, by localId. */
    val shownIds: Flow<Set<String>> =
        combine(session.state, importer.sections, choices, ::shownIds).distinctUntilChanged()

    /** Every machine section the list shows: the live Mac's own, then the others saved here. */
    val listedSections: Flow<List<MachineSection>> =
        combine(importer.sections, session.state, choices, feeds, away.state) {
                own,
                s,
                choices,
                feeds,
                away
            ->
            shownSections(s, own, choices) + pairedSections(s, own, feeds, choices, away)
        }.distinctUntilChanged()

    init {
        combine(session.state, importer.sections, choices, session.foreground) {
                s,
                own,
                choices,
                fg
            ->
            if (fg) otherSavedMachines(s, own, choices) else emptyList()
        }
            .distinctUntilChanged()
            .combine(listShown) { records, shown -> records to shown }
            .onEach { (records, shown) -> keep(records, shown) }
            .launchIn(scope)
        combine(session.state, importer.sections, choices, ::openedThroughLiveMac)
            .distinctUntilChanged()
            .onEach { slugs -> slugs.forEach(importer::pairDirectly) }
            .launchIn(scope)
        session.foreground.drop(1).filter { it }.onEach { retryNow() }.launchIn(scope)
    }

    /**
     * Tick or clear a machine in the title menu. Clearing the live Mac moves the
     * connection to the first machine still ticked; the last one stays ticked.
     */
    fun toggle(macId: String) {
        val s = session.state.value
        val own = ownSections(s)
        val now = choices.value
        if (macId != s.activeMacId) {
            val mac = s.macs.firstOrNull { it.localId == macId } ?: return
            write(now.with(macId, shown = !now.shows(mac, s, own)))
            return
        }
        val next = s.macs.firstOrNull { it.localId != macId && now.shows(it, s, own) } ?: return
        write(now.with(macId, shown = false))
        session.switchTo(next)
    }

    /**
     * A projects list came on screen or went off it. With none on screen, the links
     * close after a grace, and each section keeps what its machine last listed until a
     * list is back and it answers again.
     */
    fun listAppeared(appeared: Boolean) {
        listsUp.update { maxOf(0, it + if (appeared) 1 else -1) }
        if (appeared) retryNow()
    }

    /** One listed section, the live Mac's own or a saved machine's, as it stands now. */
    fun section(slug: String): MachineSection? {
        importer.section(slug)?.let { return it }
        val s = session.state.value
        return pairedSections(s, ownSections(s), feeds.value, choices.value, away.state.value)
            .firstOrNull { it.id == slug }
    }

    /** Press the step a section offers. */
    fun take(slug: String) {
        val section = section(slug) ?: return
        val step = section.step ?: return
        val mac = section.record?.takeIf { it.via == null } ?: return importer.take(step, slug)
        when (step) {
            MachineTrouble.Step.Wake -> wake(mac, slug)

            MachineTrouble.Step.Reconnect -> {
                away.start(MachineTrouble.Connecting, slug)
                links[mac.localId]?.retryNow()
            }

            MachineTrouble.Step.PairAgain ->
                session.repairMac(mac.localId, repairReason(feeds.value[mac.localId]?.failure))

            MachineTrouble.Step.Settings -> Unit
        }
    }

    /** Wake signals, then trying its link again for a minute while it comes up. */
    private fun wake(mac: MacRecord, slug: String) {
        session.wake.send(mac)
        val following = scope.launch(start = CoroutineStart.LAZY) {
            repeat(MacWake.RETRIES) {
                links[mac.localId]?.retryNow()
                delay(MacWake.RETRY_GAP_MS)
            }
            away.start(MachineTrouble.DidntWake, slug)
        }
        away.start(MachineTrouble.Waking, slug, following)
        following.start()
    }

    private fun ownSections(s: SessionState) =
        machineSections(s, importer.state.value, away.state.value)

    private fun readChoices() = MachineChoices(
        ticked = readIds(PreferenceKeys.SHOWN_MACHINES),
        cleared = readIds(PreferenceKeys.HIDDEN_MACHINES),
        showedAll = prefs.bool(PreferenceKeys.ALL_MACHINES) ?: false
    )

    private fun readIds(key: String): Set<String> {
        val raw = prefs.string(key) ?: return emptySet()
        val list = runCatching { Json.parseToJsonElement(raw) as? JsonArray }.getOrNull()
        return list.orEmpty().mapNotNull { (it as? JsonPrimitive)?.contentOrNull }.toSet()
    }

    private fun write(choices: MachineChoices) {
        writeIds(PreferenceKeys.SHOWN_MACHINES, choices.ticked)
        writeIds(PreferenceKeys.HIDDEN_MACHINES, choices.cleared)
    }

    private fun writeIds(key: String, ids: Set<String>) =
        prefs.setString(key, JsonArray(ids.sorted().map(::JsonPrimitive)).toString())

    /**
     * Keep `records` listed, and connected while the list [shown], opening the new
     * ones and closing the rest.
     */
    private fun keep(records: List<MacRecord>, shown: Boolean) {
        away.load()
        val listed = records.associateBy { it.localId }
        val live = if (shown) listed else emptyMap()
        for (id in links.keys - live.keys) links.remove(id)?.stop()
        mutableFeeds.update { feeds -> feeds.filterKeys { it in listed } }
        for ((id, record) in live) {
            if (id in links) continue
            val credential = credentials.load(id) ?: continue
            mutableFeeds.update {
                val feed = it[id] ?: MachineFeed()
                it + (id to feed.copy(state = MachineFeed.State.Connecting))
            }
            val link = MachineFeedLink(record, credential, env) { apply(id, it) }
            links[id] = link
            link.start()
        }
    }

    private fun retryNow() = links.values.toList().forEach { it.retryNow() }

    private fun apply(id: String, update: MachineFeedLink.Update) {
        if (id !in links) return
        val feed = mutableFeeds.value[id] ?: MachineFeed()
        val section = savedSection(id)
        val next = when (update) {
            MachineFeedLink.Update.Connecting -> feed.copy(state = MachineFeed.State.Connecting)

            // One without a list yet stays as last seen until it has sent it.
            MachineFeedLink.Update.Ready -> feed.copy(state = MachineFeed.State.Ready)
                .let { if (it.projects != null) it.answered() else it }

            is MachineFeedLink.Update.Projects -> {
                away.saw(update.projects, id)
                feed.copy(projects = update.projects, state = MachineFeed.State.Ready).answered()
            }

            is MachineFeedLink.Update.Failed -> {
                if (feed.state == MachineFeed.State.Ready) away.left(id)
                if (away.isTrying(MachineTrouble.Connecting, section)) away.settle(section)
                feed.copy(
                    state = MachineFeed.State.Offline,
                    away = true,
                    failure = update.reason
                )
            }
        }
        if (feed.away && !next.away) away.settle(section)
        mutableFeeds.update { it + (id to next) }
    }
}

/** How long the links stay up after the list goes off screen, for a quick look at a project. */
private const val LEAVE_GRACE_MS = 30_000L

/** The saved machines the list shows, the live Mac among them, by localId. */
fun shownIds(s: SessionState, own: List<MachineSection>, choices: MachineChoices): Set<String> =
    s.macs.filter { choices.shows(it, s, own) }.map { it.localId }.toSet()

/**
 * The live Mac's own machines the list shows through it: the ones this phone has no
 * pairing of its own with. One paired here lists over its own connection instead, and
 * one that isn't saved yet has no tick to clear.
 */
fun shownSections(
    s: SessionState,
    own: List<MachineSection>,
    choices: MachineChoices
): List<MachineSection> = own.filter { section ->
    section.record?.let { it.via != null && choices.shows(it, s, own) } ?: true
}

/**
 * Listed machines saved here without a pairing of their own, that the live Mac can
 * get a pairing code from right now.
 */
fun openedThroughLiveMac(
    s: SessionState,
    own: List<MachineSection>,
    choices: MachineChoices
): List<String> = shownSections(s, own, choices)
    .filter { it.record?.via != null && it.machine.state == RemoteMachine.State.Ready }
    .map { it.id }

/**
 * Ticked machines the phone lists over a connection of its own: every one paired
 * with it directly, the live Mac aside.
 */
fun otherSavedMachines(
    s: SessionState,
    own: List<MachineSection>,
    choices: MachineChoices
): List<MacRecord> {
    if (s.demoMode) return emptyList()
    return s.macs.filter { mac ->
        mac.localId != s.activeMacId && mac.via == null && choices.shows(mac, s, own)
    }
}

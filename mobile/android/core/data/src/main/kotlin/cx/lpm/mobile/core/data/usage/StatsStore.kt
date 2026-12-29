package cx.lpm.mobile.core.data.usage

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.requestStats
import cx.lpm.mobile.core.data.session.GenerationTimeout
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.AgentStats
import cx.lpm.mobile.core.model.UsageMachine
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

data class StatsState(
    /** Null until the first load lands. */
    val stats: AgentStats? = null,
    val loading: Boolean = false,
    val error: String? = null,
    /** The selected period: 1, 7 or 30 days, 0 = all time. */
    val days: Int = 30,
    /** Whose usage: "all", "local" or a paired computer's slug. */
    val machine: String = ALL_MACHINES,
    /** The computers [machine] is picked from, this Mac first. */
    val machines: List<UsageMachine> = emptyList(),
    /** Which longer period to offer when this one has no usage. */
    val earlier: EarlierUsage = EarlierUsage()
)

const val ALL_MACHINES = "all"
const val LOCAL_MACHINE = "local"

/**
 * Agent token-usage stats (iOS `AppModel` stats, the desktop Stats page). It also
 * hands the usage rows their `days: 1` answers for this Mac: one `stats` reply serves
 * both, told apart by the period and computer it echoes.
 */
class StatsStore(private val session: MacSession) : SessionStore {
    private val mutable = MutableStateFlow(StatsState())
    val state: StateFlow<StatsState> = mutable.asStateFlow()

    private val replies = MutableSharedFlow<AgentStats>(extraBufferCapacity = REPLY_BUFFER)

    /** Every stats answer, whoever asked: the Token activity widget reads its own here. */
    val received: SharedFlow<AgentStats> = replies.asSharedFlow()

    // Re-issues the query after a reconnect while the Stats screen is open.
    private var active = false

    // The computer shown came from the last visit rather than a pick just now.
    private var machineRemembered = false

    // Whose computers a pick is one of. Demo Mode has nothing to remember.
    private val mac: String?
        get() = session.state.value.let { if (it.demoMode) null else it.activeMacId }

    // The scan replies asynchronously and can arrive out of order (the Mac scans
    // history files off the socket), so a superseded timeout must not clear a newer load.
    private val timeout = GenerationTimeout<String>(session.scope)

    private val usage: UsageStore get() = session.store()

    override fun wire(client: LpmClient) {
        client.onStats = ::receive
    }

    override fun reset() {
        timeout.cancelAll()
        active = false
        machineRemembered = false
        mutable.value = StatsState()
    }

    /**
     * A stats scan in flight can't survive the reconnect; re-issue it if the screen is
     * still open, otherwise just drop the spinner.
     */
    override fun onConnectionReset() {
        if (active) {
            load(state.value.days)
        } else {
            mutable.update { it.copy(loading = false) }
        }
    }

    /** The Stats screen came up: it opens where it was left. */
    fun open() {
        val mac = mac ?: return load(state.value.days)
        val choice = session.preferences.statsChoice()
        machineRemembered = true
        load(choice.days, choice.machine(mac))
    }

    fun pick(days: Int) {
        load(days)
        if (mac == null) return
        session.preferences.run { saveStatsChoice(statsChoice().copy(days = days)) }
    }

    fun pick(machine: String) {
        machineRemembered = false
        load(state.value.days, machine)
        val mac = mac ?: return
        session.preferences.run { saveStatsChoice(statsChoice().picking(machine, mac)) }
    }

    /**
     * A remembered computer that can't be read gives way to all of them together, and
     * stays the choice for when it's back.
     */
    private fun showAllInstead(): Boolean {
        if (!machineRemembered || state.value.machine == ALL_MACHINES) return false
        load(state.value.days, ALL_MACHINES)
        return true
    }

    /**
     * Load a period (1/7/30 days, 0 = all time) and, when given, a computer to show.
     * Marks the screen active so a reconnect re-issues the query, and dims rather than
     * blanks while reloading. [fresh] scans again instead of reusing the Mac's read
     * from the last minute.
     */
    fun load(days: Int, machine: String? = null, fresh: Boolean = false) {
        active = true
        mutable.update {
            // Another computer's numbers aren't a dimmed version of these ones.
            val switched = machine != null && machine != it.machine
            it.copy(
                days = days,
                machine = machine ?: it.machine,
                stats = if (switched) null else it.stats,
                earlier = if (switched) EarlierUsage() else it.earlier,
                loading = true,
                error = null
            )
        }
        session.client?.requestStats(days, state.value.machine, fresh)
        // If the scan never answers (an old Mac that doesn't know this message, or a
        // reply lost while the socket stayed up), give up so the screen shows an error
        // instead of an endless skeleton. A reload keeps its data; only the first,
        // dataless load surfaces the error.
        timeout.arm(STATS, STATS_TIMEOUT_MS) {
            if (!state.value.loading) return@arm
            mutable.update {
                it.copy(
                    loading = false,
                    error = if (it.stats ==
                        null
                    ) {
                        "Couldn't load stats. Pull to refresh."
                    } else {
                        it.error
                    }
                )
            }
        }
    }

    /** Pull-to-refresh: re-request when live, else reconnect. */
    suspend fun refresh() {
        if (session.state.value.isReady) {
            load(state.value.days, fresh = true)
        } else {
            session.reconnectIfNeeded()
        }
        delay(REFRESH_SETTLE_MS)
    }

    /** The Stats screen closed: a straggler reply or a reconnect stops refetching. */
    fun screenDidClose() {
        active = false
        mutable.update { it.copy(earlier = it.earlier.stopped()) }
    }

    private fun lookEarlier(step: (EarlierUsage) -> EarlierUsage) {
        val next = step(state.value.earlier)
        mutable.update { it.copy(earlier = next) }
        if (active) next.asked?.let { session.client?.requestStats(it, state.value.machine, false) }
    }

    private fun receive(stats: AgentStats?, error: String?) {
        if (stats != null) {
            replies.tryEmit(stats)
            // The usage rows ask for this Mac's today alone; the echoed period and
            // computer tell their answer apart from the Stats screen's.
            if (stats.days == 1 && (stats.machine ?: LOCAL_MACHINE) == LOCAL_MACHINE) {
                usage.applyToday(stats)
            }
            // Only the current period and computer may land; a superseded one is stale.
            // A Mac that predates picking echoes no computer.
            if (stats.days != state.value.days ||
                (stats.machine != null && stats.machine != state.value.machine)
            ) {
                if (state.value.earlier.awaits(stats)) lookEarlier { it.received(stats) }
                return
            }
            timeout.cancel(STATS)
            mutable.update {
                it.copy(stats = stats, machines = stats.machines, error = null, loading = false)
            }
            lookEarlier { it.shown(stats) }
        } else if (state.value.loading) {
            // A failure echoes no period; only a screen waiting on one claims it.
            timeout.cancel(STATS)
            if (showAllInstead()) return
            mutable.update { it.copy(loading = false, error = error ?: "Couldn't load stats.") }
        } else {
            mutable.update { it.copy(earlier = it.earlier.stopped()) }
        }
    }

    private companion object {
        const val STATS = "stats"
        const val STATS_TIMEOUT_MS = 30_000L
        const val REFRESH_SETTLE_MS = 500L
        const val REPLY_BUFFER = 8
    }
}

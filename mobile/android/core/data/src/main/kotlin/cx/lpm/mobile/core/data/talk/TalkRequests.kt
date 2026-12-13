package cx.lpm.mobile.core.data.talk

import cx.lpm.mobile.core.data.agents.AgentLaunchStore
import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.LpmClientFactory
import cx.lpm.mobile.core.data.client.talkRun
import cx.lpm.mobile.core.data.client.watchTalkPlan
import cx.lpm.mobile.core.data.link.HostProber
import cx.lpm.mobile.core.data.mac.CredentialStore
import cx.lpm.mobile.core.data.mac.MacRecord
import cx.lpm.mobile.core.data.mac.MacStore
import cx.lpm.mobile.core.data.mac.ThisDevice
import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.push.MacErrand
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.model.AgentOption
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.TalkPlan
import cx.lpm.mobile.core.protocol.TalkPlanReply
import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton

/** What came of asking a Mac for a plan apart from the Talk sheet. */
sealed interface TalkPlanned {
    /** The Mac's reply, from the Mac with `serverId`, which runs the plan if approved. */
    data class Reply(val reply: TalkPlanReply, val serverId: String?) : TalkPlanned

    /** The phone has no Mac it reaches directly. */
    data object NoMac : TalkPlanned

    /** The live Mac didn't answer. */
    data object NoAnswer : TalkPlanned

    data class Unreachable(val macName: String) : TalkPlanned

    /** That Mac's lpm predates Talk. */
    data class TooOld(val macName: String) : TalkPlanned
}

/** What came of running an approved plan apart from the Talk sheet. */
sealed interface TalkRan {
    data object Started : TalkRan

    data class Refused(val error: String) : TalkRan

    /** The Mac the plan came from is no longer saved on this phone. */
    data object UnknownMac : TalkRan

    data class Unreachable(val macName: String) : TalkRan
}

/**
 * Talk for lpm Link on the watch (iOS `WatchTalk`'s Mac side): a sentence goes to the Mac
 * the app works with, on the live link when the app has one, else on a connection of its
 * own, and an approved plan runs on the Mac it came from. The watch's request may have
 * started the process, so the stored Macs and keys load first.
 */
@Singleton
class TalkRequests @Inject constructor(
    private val session: MacSession,
    private val prefs: AppPreferences,
    private val credentials: CredentialStore,
    private val macStore: MacStore,
    clients: LpmClientFactory,
    prober: HostProber,
    device: ThisDevice
) {
    private val errand = MacErrand(clients, prober, credentials, device.name)

    /** The live Mac's projects, as last listed, for naming what a plan acts on. */
    val projects: List<Project> get() = session.store<ProjectsStore>().state.value.projects

    /** The agents the live Mac starts, once listed. */
    val agents: List<AgentOption>
        get() = session.store<AgentLaunchStore>().state.value.options.orEmpty()

    suspend fun plan(sentence: String): TalkPlanned {
        load()
        val talk = session.store<TalkStore>()
        if (talk.state.value.available && session.state.value.isReady) {
            val serverId = session.state.value.activeRecord?.serverId
            val reply = talk.watchPlan(sentence) ?: return TalkPlanned.NoAnswer
            return TalkPlanned.Reply(reply, serverId)
        }
        val mac = activeMac() ?: return TalkPlanned.NoMac
        var old = false
        val reply = errand.run<TalkPlanReply>(mac, PLAN_TIMEOUT_MS) { client, done ->
            if (LpmClient.TALK_FEATURE in client.hostFeatures) {
                val reqId = UUID.randomUUID().toString()
                client.onTalkPlan = { if (it.reqId == reqId) done(it) }
                client.watchTalkPlan(reqId, sentence)
            } else {
                old = true
                done(NO_PLAN)
            }
        }
        return when {
            old -> TalkPlanned.TooOld(mac.displayName)
            reply == null -> TalkPlanned.Unreachable(mac.displayName)
            else -> TalkPlanned.Reply(reply, mac.serverId)
        }
    }

    suspend fun run(plan: TalkPlan, serverId: String?): TalkRan {
        load()
        val state = session.state.value
        if (state.isReady && session.store<TalkStore>().state.value.available &&
            state.activeRecord?.serverId == serverId
        ) {
            return session.store<TalkStore>().watchRun(plan)?.let(TalkRan::Refused)
                ?: TalkRan.Started
        }
        val mac = macStore.loadRecords().firstOrNull {
            it.via == null && !serverId.isNullOrEmpty() && it.serverId == serverId
        } ?: return TalkRan.UnknownMac
        val ran = errand.run<Ran>(mac, RUN_TIMEOUT_MS) { client, done ->
            val reqId = UUID.randomUUID().toString()
            client.onTalkRun = { if (it.reqId == reqId) done(Ran(it.error)) }
            client.talkRun(reqId, plan)
        } ?: return TalkRan.Unreachable(mac.displayName)
        return ran.error?.let(TalkRan::Refused) ?: TalkRan.Started
    }

    private data class Ran(val error: String?)

    private suspend fun load() {
        if (!prefs.isLoaded) prefs.load()
        if (!credentials.isLoaded) credentials.load()
    }

    /** The Mac the app last worked with, when the phone reaches it directly. */
    private fun activeMac(): MacRecord? {
        val records = macStore.loadRecords()
        val active = macStore.loadActiveId()?.let { id -> records.firstOrNull { it.localId == id } }
            ?: records.firstOrNull()
        return active?.takeIf { it.via == null }
    }

    private companion object {
        const val PLAN_TIMEOUT_MS = 60_000L
        const val RUN_TIMEOUT_MS = 30_000L

        val NO_PLAN = TalkPlanReply(
            reqId = "",
            plan = null,
            candidates = emptyList(),
            error = "",
            unsupported = true
        )
    }
}

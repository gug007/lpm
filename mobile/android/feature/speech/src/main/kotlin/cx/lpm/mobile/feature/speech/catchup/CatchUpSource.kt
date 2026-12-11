package cx.lpm.mobile.feature.speech.catchup

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.projects.AgentRepliesStore
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.projects.markRepliesRead
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.model.AgentReply
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.feature.speech.data.SpeechLink
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map

/** The Mac whose replies Catch up reads. */
interface CatchUpSource {
    val session: SessionKey

    /** The unread replies as Messages lists them, newest first; null while the Mac is away. */
    val unread: Flow<List<CatchUpItem>?>

    /**
     * The Mac whose agents take a reply from here: their own Mac, not one reached through
     * another. Null when it takes none.
     */
    val server: String?

    val connected: Boolean

    fun requestSpeech(reqId: String, text: String)

    /** Marks [items] read, while they're still what their agents left. */
    fun markRead(items: List<CatchUpItem>)

    fun showError(message: String)
}

internal class SessionCatchUpSource(private val mac: MacSession, override val session: SessionKey) :
    CatchUpSource {
    private val projects: ProjectsStore = mac.store()
    private val macId = mac.state.value.activeRecord?.localId

    override val connected: Boolean get() = mac.state.value.isReady

    override val unread: Flow<List<CatchUpItem>?> = combine(
        mac.store<AgentRepliesStore>().replies,
        mac.state.map { it.isReady && it.activeRecord?.localId == macId }.distinctUntilChanged(),
        projects.state.map { it.projectsLoaded }.distinctUntilChanged(),
        mac.link.state.map { it.listAsOf == null }.distinctUntilChanged()
    ) { replies, ready, loaded, live ->
        replies.filter { it.unread }.map(::item).takeIf { ready && loaded && live }
    }

    private fun item(reply: AgentReply): CatchUpItem {
        val project = projects.state.value.projects.find { it.name == reply.project }
        val entry = project?.statusEntries?.find { it.key == reply.row.id }
        return CatchUpItem(reply, entry?.timestamp ?: reply.at)
    }

    override val server: String?
        get() = mac.state.value.activeRecord?.takeIf {
            it.via == null &&
                LpmClient.ANSWER_AGENT_FEATURE in mac.client?.hostFeatures.orEmpty()
        }?.serverId

    override fun requestSpeech(reqId: String, text: String) =
        mac.store<SpeechLink>().request(reqId, text)

    override fun markRead(items: List<CatchUpItem>) =
        projects.markRepliesRead(items.map { it.reply })

    override fun showError(message: String) = mac.alerts.showError(message)
}

package cx.lpm.mobile.core.data.terminals

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.push.NotificationOpenTarget
import cx.lpm.mobile.core.data.push.NotificationOpens
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore

/**
 * The computer's Open on <phone> while the app is open (iOS `wireRevealTab`): the
 * tab it names opens here, as a tapped notification would open it.
 */
class OpenTabStore(private val session: MacSession, private val opens: NotificationOpens) :
    SessionStore {
    override fun wire(client: LpmClient) {
        client.onOpenTab = { project, id ->
            val named = project.isNotEmpty() && id.isNotEmpty()
            if (named && client === session.client && !session.isVisit) {
                opens.open(
                    NotificationOpenTarget(
                        serverId = session.state.value.activeRecord?.serverId,
                        project = project,
                        kind = NotificationOpenTarget.Kind.Terminal,
                        itemId = id
                    )
                )
            }
        }
    }

    override fun reset() = Unit
}

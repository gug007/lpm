package cx.lpm.mobile.feature.mac.data

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.session.MacSession

/** What the Mac says about its updates, to the store, while [client] is the live one. */
internal fun MacUpdateStore.listen(client: LpmClient, session: MacSession) {
    client.onBuild = { build ->
        if (client === session.client && !session.state.value.demoMode) noteBuild(build)
    }
    client.onUpdateCheck = { if (client === session.client) apply(it) }
    client.onUpdateProgress = { if (client === session.client) apply(it) }
    client.onUpdateInstall = { _, error -> if (client === session.client) finished(error) }
    client.onUpdateCancel = { stopping ->
        if (client === session.client) cancelAnswered(stopping)
    }
    client.onUpdateScheduled = { if (client === session.client) noteScheduled(it) }
    client.onUpdateSchedule = { scheduled, error ->
        if (client === session.client) scheduleAnswered(scheduled, error)
    }
    client.onUpdateUnschedule = { if (client === session.client) unscheduleAnswered() }
}

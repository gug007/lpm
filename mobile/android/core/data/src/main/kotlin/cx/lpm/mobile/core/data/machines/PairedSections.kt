package cx.lpm.mobile.core.data.machines

import cx.lpm.mobile.core.data.mac.MacRecord
import cx.lpm.mobile.core.data.session.SessionState
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.RemoteMachine

/** The other machines' sections, in the order they were saved. */
fun pairedSections(
    s: SessionState,
    own: List<MachineSection>,
    feeds: Map<String, MachineFeed>,
    choices: MachineChoices,
    away: AwayState = AwayState()
): List<MachineSection> = otherSavedMachines(s, own, choices).mapNotNull { mac ->
    val feed = feeds[mac.localId] ?: return@mapNotNull null
    // Until its own connection has listed them, the live Mac's word for its
    // projects stands in.
    val projects = feed.projects ?: own
        .firstOrNull { it.machine.serverId != null && it.machine.serverId == mac.serverId }
        ?.machine?.projects
    if (feed.away) {
        return@mapNotNull awaySection(
            machine = savedMachine(mac, projects = null, ready = false),
            key = AwayComputers.key(mac),
            record = mac,
            pending = null,
            trouble = ownTrouble(feed.failure, wakes = !mac.wake.isNullOrEmpty()),
            away = away,
            told = projects.orEmpty()
        )
    }
    MachineSection(
        machine = savedMachine(mac, projects, ready = feed.state == MachineFeed.State.Ready),
        rows = machineRows(projects.orEmpty()),
        record = mac,
        pending = null,
        throughMac = false,
        note = MachineFeedNote.Connecting.takeIf {
            feed.state == MachineFeed.State.Connecting && feed.projects == null
        }
    )
}

private fun savedMachine(mac: MacRecord, projects: List<Project>?, ready: Boolean) = RemoteMachine(
    slug = savedSection(mac.localId),
    name = mac.displayName,
    platform = mac.platform,
    serverId = mac.serverId,
    state = if (ready) RemoteMachine.State.Ready else RemoteMachine.State.Offline,
    projects = projects,
    relay = false
)

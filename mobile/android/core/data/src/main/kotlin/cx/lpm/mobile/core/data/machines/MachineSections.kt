package cx.lpm.mobile.core.data.machines

import cx.lpm.mobile.core.data.mac.MacRecord
import cx.lpm.mobile.core.data.projects.SidebarRow
import cx.lpm.mobile.core.data.session.SessionState
import cx.lpm.mobile.core.model.MachineTrouble
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.RemoteMachine

/**
 * A machine the live Mac connects to — a Linux server or another Mac — as a section
 * of the projects list, in the slot the Mac's own sidebar gives it.
 */
data class MachineSection(
    val machine: RemoteMachine,
    val rows: List<SidebarRow>,
    /** The machine as saved on this phone; null until it has been added here. */
    val record: MacRecord?,
    /** Where adding it to this phone stands, while it isn't on it or only opens through the Mac. */
    val pending: MachineImportStatus?,
    /** Not on this phone, but the live Mac can carry the phone to it. */
    val throughMac: Boolean,
    /** How a machine saved here is doing, until it has listed its projects. */
    val note: MachineFeedNote? = null,
    /** Why it isn't answering, or only slowly. */
    val trouble: MachineTrouble? = null,
    /** When the rows of one that is away were last live, in epoch milliseconds. */
    val lastSeen: Long? = null
) {
    val id: String get() = machine.slug
    val projectCount: Int get() = rows.count { !it.isChild }

    /** Not connected: its rows are the ones last seen on it. */
    val isAway: Boolean get() = trouble != null && !machine.isConnected
    val canOpen: Boolean get() = !isAway && (record != null || throughMac)

    /** Paired with this phone itself, rather than reached through the live Mac. */
    val hasOwnConnection: Boolean get() = record != null && record.via == null

    /** The step this phone has a button for; the rest are taken on the Mac. */
    val step: MachineTrouble.Step?
        get() = when (val step = trouble?.step) {
            MachineTrouble.Step.Settings -> null
            MachineTrouble.Step.PairAgain -> step.takeIf { hasOwnConnection }
            else -> step
        }
}

/**
 * A machine's projects with each copy right under the project it was made from, the
 * way the Mac's sidebar nests them.
 */
fun machineRows(projects: List<Project>): List<SidebarRow> {
    val names = projects.map { it.name }.toSet()
    fun hasParent(p: Project) = p.parentName.isNotEmpty() && p.parentName in names
    val children = projects.filter(::hasParent).groupBy { it.parentName }
    val out = mutableListOf<SidebarRow>()
    val seen = mutableSetOf<String>()
    fun emit(p: Project, isChild: Boolean) {
        if (!seen.add(p.name)) return
        out += SidebarRow(p, isChild)
        children[p.name].orEmpty().forEach { emit(it, isChild = true) }
    }
    projects.filterNot(::hasParent).forEach { emit(it, isChild = false) }
    projects.forEach { emit(it, isChild = true) }
    return out
}

/**
 * The live Mac's machines, each with its projects: the ones it holds now, or while it is
 * [away] the ones last seen on it.
 */
fun machineSections(
    session: SessionState,
    importer: MachineImportState,
    away: AwayState = AwayState()
): List<MachineSection> {
    val pending = importer.rows(session.macs).distinctBy { it.id }.associate { it.id to it.status }
    // Only a Mac this phone reaches itself can carry it on to another machine.
    val relays = session.activeRecord?.via == null
    return importer.machines.filter { it.isListed }.map { m ->
        val record = importer.record(m, session.macs)
        if (!m.isConnected) {
            val key = importer.sourceId?.let { AwayComputers.key(it, m.slug) }
            return@map awaySection(m, key, record, pending[m.slug], m.trouble, away)
        }
        MachineSection(
            machine = m,
            rows = machineRows(m.projects.orEmpty()),
            record = record,
            pending = pending[m.slug] ?: importer.directPairing(m).takeIf { record?.via != null },
            throughMac = record == null && relays && m.relay,
            trouble = away.trying[m.slug] ?: m.trouble
        )
    }
}

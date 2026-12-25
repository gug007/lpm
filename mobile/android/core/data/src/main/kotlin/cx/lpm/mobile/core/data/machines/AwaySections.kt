package cx.lpm.mobile.core.data.machines

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.mac.MacRecord
import cx.lpm.mobile.core.data.session.RepairReason
import cx.lpm.mobile.core.model.MachineTrouble
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.RemoteMachine

/** Where the sections of the machines saved on this phone keep their place. */
fun savedSection(localId: String): String = "saved:$localId"

/**
 * A computer in the projects list that isn't answering (iOS `AppModel+AwayComputers`): it
 * keeps its section, with why, the one step that may bring it back, and the projects this
 * phone last saw on it under [key], or else the ones [told] by the live Mac.
 */
internal fun awaySection(
    machine: RemoteMachine,
    key: String?,
    record: MacRecord?,
    pending: MachineImportStatus?,
    trouble: MachineTrouble?,
    away: AwayState,
    told: List<Project> = emptyList()
): MachineSection {
    val seen = key?.let { away.seen[it] }
    val projects = seen?.projects ?: told.map(::SeenProject)
    return MachineSection(
        machine = machine,
        rows = machineRows(projects.map { it.project }),
        record = record,
        pending = pending,
        throughMac = false,
        trouble = away.trying[machine.slug] ?: trouble,
        lastSeen = seen?.takeIf { it.projects.isNotEmpty() }?.at
    )
}

/**
 * Why this phone's own connection to a saved machine failed, with Wake only for one it
 * has a way to wake.
 */
internal fun ownTrouble(failure: String?, wakes: Boolean): MachineTrouble = when (failure) {
    LpmClient.IDENTITY_CHANGED_ERROR ->
        MachineTrouble("Identity changed", step = MachineTrouble.Step.PairAgain)

    LpmClient.UNAUTHORIZED_ERROR, LpmClient.REVOKED_ERROR ->
        MachineTrouble("No longer authorized", step = MachineTrouble.Step.PairAgain)

    LpmClient.REFUSED_ERROR ->
        MachineTrouble("lpm isn't answering", step = MachineTrouble.Step.Reconnect)

    else -> MachineTrouble(
        "Not responding",
        step = if (wakes) MachineTrouble.Step.Wake else MachineTrouble.Step.Reconnect
    )
}

internal fun repairReason(failure: String?): RepairReason = when (failure) {
    LpmClient.IDENTITY_CHANGED_ERROR -> RepairReason.Identity
    LpmClient.REVOKED_ERROR -> RepairReason.Removed
    else -> RepairReason.NotRecognized
}

package cx.lpm.mobile.feature.projects.list

import cx.lpm.mobile.core.data.machines.MachineFeedNote
import cx.lpm.mobile.core.data.machines.MachineImportStatus
import cx.lpm.mobile.core.data.machines.MachineSection
import cx.lpm.mobile.core.model.MachineTrouble
import cx.lpm.mobile.core.model.projectAgentRows
import cx.lpm.mobile.core.model.withTabFacts
import java.time.Instant

/**
 * A machine's header and, while it is open (it is unless shut here), each of its
 * projects with the agents it has going. Only the Mac knows its own tabs' names, so
 * a machine's terminals go by their agents'.
 */
internal fun machineListRows(section: MachineSection, inputs: RowInputs): List<ProjectsListRow> {
    val machine = section.machine
    val open = inputs.expanded["m:" + section.id] ?: true
    val opensOnlyBySwitching =
        !section.isAway && machine.projects == null && section.record != null
    val header = ProjectsListRow.MachineEntry(
        slug = section.id,
        name = machine.name,
        linuxHost = machine.isLinuxHost,
        detail = section.detail(inputs.activeMacId),
        count = if (machine.projects != null) section.projectCount else null,
        opensOnlyBySwitching = opensOnlyBySwitching,
        canOpen = section.canOpen,
        expanded = open,
        foldedAgents = if (open) emptyList() else section.rows.foldedAgents(inputs),
        trouble = section.troubleEntry(inputs),
        folds = if (section.isAway) section.rows.isNotEmpty() else !opensOnlyBySwitching
    )
    val projects = section.rows.map { row ->
        ProjectsListRow.MachineProjectEntry(
            slug = section.id,
            project = row.project,
            agents = projectAgentRows(row.project, inputs.now, emptyMap())
                .withTabFacts(row.project.scheduledPanes),
            canOpen = section.canOpen,
            stale = inputs.stale,
            away = section.isAway
        )
    }
    return if (open) {
        listOf(header) + projects
    } else {
        listOf(header.copy(waiting = projects.foldedInto(header.key)))
    }
}

private fun MachineSection.troubleEntry(inputs: RowInputs): MachineTroubleEntry? = trouble?.let {
    MachineTroubleEntry(
        trouble = it,
        away = isAway,
        step = step,
        // The live Mac takes a step on its own machines, so only while it's connected.
        stepEnabled = hasOwnConnection || inputs.linkReady,
        lastSeen = lastSeen?.let(Instant::ofEpochMilli),
        mac = inputs.macName,
        macNoun = inputs.macNoun,
        wakeHint = when {
            it != MachineTrouble.DidntWake -> null
            machine.platform == "macos" -> WakeHint.Mac
            else -> WakeHint.Other
        }
    )
}

private fun MachineSection.detail(activeMacId: String?): MachineDetail? {
    when (note) {
        MachineFeedNote.Connecting -> return MachineDetail.Connecting
        null -> Unit
    }
    val via = record?.via
    if (via != null && via.macId == activeMacId) {
        return when (val status = pending) {
            MachineImportStatus.Adding -> MachineDetail.ConnectingDirectly

            is MachineImportStatus.Failed ->
                MachineDetail.ThroughMac(MachineDetail.ThroughMac.Why.Failed, status.message)

            MachineImportStatus.Revoked ->
                MachineDetail.ThroughMac(MachineDetail.ThroughMac.Why.Revoked)

            MachineImportStatus.NeedsUpdate ->
                MachineDetail.ThroughMac(MachineDetail.ThroughMac.Why.NeedsUpdate)

            MachineImportStatus.Removed, MachineImportStatus.Offline, null ->
                MachineDetail.OpensThroughMac
        }
    }
    return when (val status = pending) {
        MachineImportStatus.Adding -> MachineDetail.Adding

        is MachineImportStatus.Failed -> MachineDetail.Failed(status.message)

        MachineImportStatus.Removed ->
            if (throughMac) MachineDetail.OpensThroughMac else MachineDetail.NotOnPhone

        MachineImportStatus.Revoked -> MachineDetail.Revoked

        MachineImportStatus.NeedsUpdate -> MachineDetail.NeedsUpdate

        MachineImportStatus.Offline, null -> null
    }
}

package cx.lpm.mobile.feature.projects.services

import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.component.ButtonRow
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.PickerRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.PortClaim
import cx.lpm.mobile.core.model.trimmingWhitespace
import cx.lpm.mobile.feature.projects.R as ProjectsR

/**
 * The port a service listens on, who else has it, and what a start does when it is busy.
 * A port someone has can still be saved as typed.
 */
@Composable
internal fun ServicePortSection(
    draft: ServiceDraft,
    claim: PortClaim?,
    runsOn: Int?,
    onEdit: ((ServiceDraft) -> ServiceDraft) -> Unit
) {
    ListSection(
        footer = listOfNotNull(
            stringResource(ProjectsR.string.service_port_footer),
            runsOn?.let { stringResource(ProjectsR.string.service_port_moved, it.toString()) }
        ).joinToString(" ")
    ) {
        LabeledField(
            title = stringResource(ProjectsR.string.service_port),
            value = draft.port,
            onValueChange = { v -> onEdit { it.copy(port = v) } },
            placeholder = "3000",
            keyboardType = KeyboardType.Number
        )
        if (claim != null) {
            ListRow {
                Icon(
                    painter = painterResource(R.drawable.ic_warning_fill),
                    contentDescription = null,
                    tint = LpmTheme.colors.orange,
                    modifier = Modifier.size(20.dp)
                )
                Spacer(Modifier.width(12.dp))
                Text(
                    text = claimText(claim),
                    style = LpmTheme.typography.subheadline,
                    modifier = Modifier.weight(1f)
                )
            }
            if (claim.next > 0) {
                val next = claim.next.toString()
                ButtonRow(
                    text = stringResource(ProjectsR.string.service_port_use, next),
                    onClick = { onEdit { it.copy(port = next) } }
                )
            }
        }
    }
    if (draft.port.trimmingWhitespace().isNotEmpty()) PortConflictSection(draft, onEdit)
}

@Composable
private fun claimText(claim: PortClaim): String {
    val port = claim.port.toString()
    return if (claim.projectLabel.isEmpty()) {
        stringResource(ProjectsR.string.service_port_claimed, claim.service, port)
    } else {
        stringResource(
            ProjectsR.string.service_port_claimed_elsewhere,
            claim.service,
            claim.projectLabel,
            port
        )
    }
}

@Composable
private fun PortConflictSection(
    draft: ServiceDraft,
    onEdit: ((ServiceDraft) -> ServiceDraft) -> Unit
) {
    val labels = mapOf(
        PortConflict.Ask to stringResource(ProjectsR.string.service_port_ask),
        PortConflict.Free to stringResource(ProjectsR.string.service_port_free),
        PortConflict.Fail to stringResource(ProjectsR.string.service_port_fail)
    )
    val hint = when (draft.portConflict) {
        PortConflict.Free -> ProjectsR.string.service_port_free_hint
        PortConflict.Fail -> ProjectsR.string.service_port_fail_hint
        PortConflict.Ask -> ProjectsR.string.service_port_ask_hint
    }
    ListSection(footer = stringResource(hint)) {
        PickerRow(
            title = stringResource(ProjectsR.string.service_port_busy),
            options = PortConflict.entries,
            selected = draft.portConflict,
            onSelect = { v -> onEdit { it.copy(portConflict = v) } },
            optionLabel = { labels.getValue(it) }
        )
    }
}

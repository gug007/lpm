package cx.lpm.mobile.feature.mac.update

import android.icu.text.ListFormatter
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.LpmConfirmationDialog
import cx.lpm.mobile.core.model.BusyAgentPlace
import cx.lpm.mobile.core.model.RestartImpact
import cx.lpm.mobile.core.model.UpdateVerdict
import cx.lpm.mobile.core.model.canWait
import cx.lpm.mobile.core.model.reviewMessage
import cx.lpm.mobile.core.model.reviewTitle
import cx.lpm.mobile.core.model.verdict
import cx.lpm.mobile.feature.mac.R

/**
 * Starts the update on the Mac. When the restart it ends in would stop work there, it
 * says what first, and offers to wait for that work to finish. [button] draws the
 * control and calls the start it is handed.
 */
@Composable
internal fun MacUpdateButton(
    state: MacUpdateUiState,
    actions: MacUpdateBarActions,
    button: @Composable (start: () -> Unit) -> Unit
) {
    var review by remember { mutableStateOf<RestartImpact?>(null) }
    var busy by remember { mutableStateOf<List<BusyAgentPlace>>(emptyList()) }
    var confirming by remember { mutableStateOf(false) }
    button {
        val impact = state.verdictImpact
        if (impact != null) {
            when (impact.verdict) {
                UpdateVerdict.Stops, UpdateVerdict.Waits -> {
                    review = impact
                    confirming = true
                }

                UpdateVerdict.Safe, UpdateVerdict.Calm -> actions.install()
            }
        } else {
            review = null
            busy = actions.busyPlaces()
            if (busy.isEmpty()) actions.install() else confirming = true
        }
    }
    if (!confirming) return
    val shown = review
    if (shown != null) {
        ReviewDialog(shown, state.macLabel, actions, onDismiss = { confirming = false })
    } else {
        BusyDialog(busy, state.macLabel, actions.install, onDismiss = { confirming = false })
    }
}

/** What updating now would stop, and Update When Done when any of it can finish. */
@Composable
private fun ReviewDialog(
    review: RestartImpact,
    macLabel: String,
    actions: MacUpdateBarActions,
    onDismiss: () -> Unit
) {
    val formatter = ListFormatter.getInstance()
    val buttons = buildList {
        if (review.canWait) {
            add(AlertButton(stringResource(R.string.mac_update_when_done)) { actions.schedule() })
        }
        add(
            if (review.stops.isEmpty()) {
                AlertButton(stringResource(R.string.mac_update_now)) { actions.install() }
            } else {
                AlertButton(stringResource(R.string.mac_update_anyway), AlertRole.Destructive) {
                    actions.install()
                }
            }
        )
        add(AlertButton(stringResource(R.string.mac_update_cancel), AlertRole.Cancel))
    }
    LpmConfirmationDialog(
        title = review.reviewTitle,
        message = review.reviewMessage(macLabel) { formatter.format(it) },
        buttons = buttons,
        onDismissRequest = onDismiss
    )
}

/** A Mac that doesn't say what the restart would do: the agents mid-task, as before. */
@Composable
private fun BusyDialog(
    busy: List<BusyAgentPlace>,
    macLabel: String,
    onInstall: () -> Unit,
    onDismiss: () -> Unit
) {
    val total = busy.sumOf { it.count }
    val agents = pluralStringResource(R.plurals.mac_update_agents, total, total)
    val places = ListFormatter.getInstance().format(busy.map { it.label })
    LpmConfirmationDialog(
        title = stringResource(
            if (total == 1) R.string.mac_update_busy_one else R.string.mac_update_busy_many
        ),
        message = stringResource(R.string.mac_update_busy_message, macLabel, agents, places),
        buttons = listOf(
            AlertButton(stringResource(R.string.mac_update_anyway), AlertRole.Destructive) {
                onInstall()
            },
            AlertButton(stringResource(R.string.mac_update_cancel), AlertRole.Cancel)
        ),
        onDismissRequest = onDismiss
    )
}

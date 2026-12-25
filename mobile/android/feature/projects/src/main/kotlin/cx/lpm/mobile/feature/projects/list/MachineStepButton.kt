package cx.lpm.mobile.feature.projects.list

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.MachineTrouble
import cx.lpm.mobile.feature.projects.R

/** The one thing that may bring a computer in the projects list back. */
@Composable
internal fun MachineStepButton(
    step: MachineTrouble.Step,
    machine: String,
    enabled: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val label = when (step) {
        MachineTrouble.Step.Wake -> stringResource(R.string.machine_step_wake)
        MachineTrouble.Step.Reconnect -> stringResource(R.string.machine_step_reconnect)
        MachineTrouble.Step.PairAgain -> stringResource(R.string.machine_step_pair_again)
        MachineTrouble.Step.Settings -> return
    }
    val spoken = stringResource(R.string.machine_step_label, label, machine)
    LinkButton(
        text = label,
        onClick = onClick,
        enabled = enabled,
        textStyle = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
        modifier = modifier.semantics { contentDescription = spoken }
    )
}

package cx.lpm.mobile.feature.projects

import androidx.compose.runtime.Composable
import cx.lpm.mobile.core.ui.RunConfirmAlert
import cx.lpm.mobile.feature.projects.newtab.ActionInputsSlot

/** The picked action's inputs, then its confirmation, while [step] says one is up. */
@Composable
internal fun ActionRunStepHost(
    step: ActionRunStep?,
    actionInputs: ActionInputsSlot,
    onSubmit: (Map<String, String>) -> Unit,
    onConfirm: () -> Unit,
    onDismiss: (ActionRunStep) -> Unit
) {
    when (step) {
        is ActionRunStep.Inputs -> actionInputs(step.action, onSubmit) { onDismiss(step) }

        is ActionRunStep.Confirm -> RunConfirmAlert(
            action = step.action,
            values = step.values,
            onRun = onConfirm,
            onDismiss = { onDismiss(step) }
        )

        null -> Unit
    }
}

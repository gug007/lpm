package cx.lpm.mobile.feature.actions.runafter

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.GlassCapsuleButton
import cx.lpm.mobile.core.designsystem.component.ListCard
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.LpmTopBar
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.Action
import cx.lpm.mobile.core.model.RunAfterOption
import cx.lpm.mobile.core.model.RunAfterWait
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.navigation.PresentationScope
import cx.lpm.mobile.feature.actions.R
import cx.lpm.mobile.feature.actions.run.ActionInputsSheet

/**
 * What an action can wait for right now (iOS `RunAfterSheet`). Picking one asks the
 * action's questions first, then has the Mac run it once that happens. [current] is
 * the wait being replaced: its option is left out, its answers start the questions.
 */
@Composable
fun RunAfterSheet(
    project: String,
    action: Action,
    current: RunAfterWait?,
    session: SessionKey,
    onDismiss: () -> Unit
) {
    PresentationScope { RunAfterSheetContent(project, action, current, session, onDismiss) }
}

@Composable
private fun RunAfterSheetContent(
    project: String,
    action: Action,
    current: RunAfterWait?,
    session: SessionKey,
    onDismiss: () -> Unit,
    viewModel: RunAfterViewModel =
        hiltViewModel<RunAfterViewModel, RunAfterViewModel.Factory>(
            key = "run-after:$session:$project:${action.name}",
            creationCallback = { it.create(project, action, current, session) }
        )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val sheet = rememberModalSheetState(medium = true)
    var asking by remember { mutableStateOf<RunAfterOption?>(null) }
    val pick = { option: RunAfterOption ->
        if (action.inputs.isEmpty()) {
            viewModel.arm(option, emptyMap())
            sheet.dismiss(onDismiss)
        } else {
            asking = option
        }
    }
    ModalSheet(onDismissRequest = onDismiss, state = sheet) {
        LpmTopBar(
            title = stringResource(R.string.run_after_title),
            modifier = Modifier.padding(top = 16.dp),
            windowInsets = WindowInsets(0),
            leading = {
                GlassCapsuleButton(
                    text = stringResource(R.string.cancel),
                    onClick = { sheet.dismiss(onDismiss) }
                )
            }
        )
        RunAfterList(state, pick)
    }
    asking?.let { option ->
        ActionInputsSheet(
            action = action,
            onSubmit = { values ->
                asking = null
                viewModel.arm(option, values)
                sheet.dismiss(onDismiss)
            },
            onDismiss = { asking = null },
            initial = current?.inputValues.orEmpty(),
            runAfter = option
        )
    }
}

@Composable
private fun RunAfterList(state: RunAfterUiState, onPick: (RunAfterOption) -> Unit) {
    Column(
        Modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            // Where iOS's list starts under the sheet's bar (measured).
            .padding(
                start = ListDefaults.Margin,
                end = ListDefaults.Margin,
                top = 43.dp,
                bottom = 20.dp
            )
    ) {
        val options = state.options
        when {
            options == null -> Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                ActivityIndicator()
            }

            options.isEmpty() -> ListCard {
                ListRow {
                    Text(
                        state.error ?: stringResource(R.string.run_after_nothing),
                        style = LpmTheme.typography.body,
                        color = LpmTheme.colors.secondaryLabel
                    )
                }
            }

            else -> ListCard {
                options.forEach { option -> RunAfterOptionRow(option) { onPick(option) } }
            }
        }
    }
}

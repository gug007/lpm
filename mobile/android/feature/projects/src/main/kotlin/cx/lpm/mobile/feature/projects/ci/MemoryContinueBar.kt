package cx.lpm.mobile.feature.projects.ci

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.component.ProminentButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.LaunchpadOption
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.feature.projects.ActionRunStepHost
import cx.lpm.mobile.feature.projects.R
import cx.lpm.mobile.feature.projects.newtab.ActionInputsSlot

/**
 * "Continue in …" under a memory session (iOS `MemoryContinueBar`): opens an agent in a
 * new tab that goes on from it, the project's other agents behind the arrow. [prompt] is
 * what the agent of that id is told.
 */
@Composable
fun MemoryContinueBar(
    session: SessionKey,
    project: String,
    enabled: Boolean,
    prompt: (agent: String) -> String,
    onSpawnedTerminal: (TerminalInfo) -> Unit,
    actionInputs: ActionInputsSlot,
    modifier: Modifier = Modifier,
    viewModel: MemoryContinueViewModel =
        hiltViewModel<MemoryContinueViewModel, MemoryContinueViewModel.Factory>(
            key = "memory-continue:$session:$project",
            creationCallback = { it.create(project, session) }
        )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val haptics = LocalHapticFeedback.current
    val shown = remember { booleanArrayOf(true) }
    DisposableEffect(Unit) { onDispose { shown[0] = false } }
    LaunchedEffect(viewModel, state.offered) { if (state.offered) viewModel.loadAgents() }
    if (!state.offered) return
    // The tab opens by itself only for someone still looking at the session.
    val open: (TerminalInfo) -> Unit = { if (shown[0]) onSpawnedTerminal(it) }

    MemoryContinueButtons(
        state = state,
        enabled = enabled,
        onStart = { option ->
            haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
            viewModel.start(option, prompt(option.agent), open)
        },
        modifier = modifier
    )
    ActionRunStepHost(
        state.step,
        actionInputs,
        onSubmit = { viewModel.submitInputs(it, open) },
        onConfirm = { viewModel.confirm(open) },
        onDismiss = viewModel::dismissStep
    )
}

@Composable
internal fun MemoryContinueButtons(
    state: MemoryContinueUiState,
    enabled: Boolean,
    onStart: (LaunchpadOption) -> Unit,
    modifier: Modifier = Modifier
) {
    val lead = state.lead
    val options = state.options.orEmpty()
    Column(
        modifier
            .fillMaxWidth()
            .background(LpmTheme.colors.systemBackground)
            .navigationBarsPadding()
            .padding(horizontal = 20.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            ProminentButton(
                text = when {
                    state.starting -> stringResource(R.string.memory_continue_starting)
                    lead != null -> stringResource(R.string.memory_continue_in, lead.label)
                    else -> stringResource(R.string.memory_continue)
                },
                onClick = { lead?.let(onStart) },
                icon = painterResource(DesignR.drawable.ic_play_arrow_fill),
                busy = state.starting,
                enabled = enabled && lead != null && !state.starting,
                modifier = Modifier.weight(1f)
            )
            if (options.size > 1) Others(options, enabled && !state.starting, onStart)
        }
        if (state.options != null && lead == null) {
            Text(
                text = stringResource(R.string.memory_continue_none),
                style = LpmTheme.typography.caption1,
                color = LpmTheme.colors.secondaryLabel
            )
        }
    }
}

@Composable
private fun Others(
    options: List<LaunchpadOption>,
    enabled: Boolean,
    onStart: (LaunchpadOption) -> Unit
) {
    val colors = LpmTheme.colors
    var open by remember { mutableStateOf(false) }
    Box {
        Box(
            Modifier
                .size(50.dp)
                .clip(CircleShape)
                .background(colors.tertiarySystemFill)
                .clickable(enabled = enabled, role = Role.Button) { open = true },
            contentAlignment = Alignment.Center
        ) {
            Icon(
                painter = painterResource(DesignR.drawable.ic_keyboard_arrow_down),
                contentDescription = stringResource(R.string.memory_continue_other),
                tint = if (enabled) colors.tint else colors.tertiaryLabel
            )
        }
        ContextMenu(expanded = open, onDismissRequest = { open = false }) {
            options.forEach { option ->
                ContextMenuItem(
                    title = stringResource(R.string.memory_continue_in, option.menuTitle),
                    onClick = {
                        open = false
                        onStart(option)
                    }
                )
            }
        }
    }
}

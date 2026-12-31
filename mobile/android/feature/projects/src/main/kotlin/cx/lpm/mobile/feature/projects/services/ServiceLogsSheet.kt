package cx.lpm.mobile.feature.projects.services

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.component.GlassCapsuleButton
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.Service
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.model.crashed
import cx.lpm.mobile.core.navigation.PresentationScope
import cx.lpm.mobile.feature.projects.ActionRunStepHost
import cx.lpm.mobile.feature.projects.R
import cx.lpm.mobile.feature.projects.newtab.ActionInputsSlot

/**
 * A service's recent pane output while it runs, or after its command ended while its
 * pane is still open — the phone's take on the desktop's service pane, with its
 * Start/Stop in the bar, or Restart once it ended; the line under it has Restart while it
 * runs, or Stop Trying while the Mac is bringing a crashed one back. Always dark, like a
 * terminal. Error lines are red, and under a crashed service's log, read from its last
 * error on, Fix with … rows hand the crash to an agent in a new tab ([onSpawnedTerminal]);
 * a service that [crashed] opens tall. [actionInputs] asks for an agent action's inputs.
 */
@Composable
fun ServiceLogsSheet(
    project: String,
    service: Service,
    session: SessionKey,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
    crashed: Boolean = false,
    onSpawnedTerminal: (TerminalInfo) -> Unit = {},
    actionInputs: ActionInputsSlot = { _, _, _ -> }
) {
    val tall = remember { crashed }
    PresentationScope {
        ServiceLogsContent(
            project,
            service,
            session,
            onDismiss,
            tall,
            onSpawnedTerminal,
            actionInputs,
            modifier
        )
    }
}

@Composable
private fun ServiceLogsContent(
    project: String,
    service: Service,
    session: SessionKey,
    onDismiss: () -> Unit,
    tall: Boolean,
    onSpawnedTerminal: (TerminalInfo) -> Unit,
    actionInputs: ActionInputsSlot,
    modifier: Modifier = Modifier,
    viewModel: ServiceLogsViewModel =
        hiltViewModel<ServiceLogsViewModel, ServiceLogsViewModel.Factory>(
            creationCallback = { it.create(project, service.name, session) }
        )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val sheet = rememberModalSheetState()
    val scroll = rememberLogScroll()
    val restart = {
        scroll.toEnd()
        viewModel.restart()
    }
    val haptics = LocalHapticFeedback.current
    val fixing = {
        haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
        sheet.dismiss(onDismiss)
    }
    LaunchedEffect(viewModel) { viewModel.follow() }
    LaunchedEffect(state.crashed) { if (state.crashed) viewModel.loadAgents() }
    DisposableEffect(viewModel) { onDispose { viewModel.consume() } }
    LpmTheme(darkTheme = true) {
        ModalSheet(
            onDismissRequest = onDismiss,
            modifier = modifier,
            fullHeight = tall,
            state = sheet,
            floating = !tall
        ) {
            Column(Modifier.fillMaxHeight(if (tall) 1f else SHEET_HEIGHT)) {
                LogsBar(
                    service.name,
                    state,
                    onClose = { sheet.dismiss(onDismiss) },
                    onToggle = viewModel::toggle,
                    onRestart = restart
                )
                LogsStatusLine(
                    service,
                    state,
                    onStopTrying = viewModel::stopTrying,
                    onRestart = restart
                )
                LogsText(
                    state,
                    scroll,
                    onFix = { if (viewModel.fix(it, onSpawnedTerminal)) fixing() },
                    modifier = Modifier.weight(1f)
                )
            }
        }
        ActionRunStepHost(
            state.step,
            actionInputs,
            onSubmit = { values ->
                if (viewModel.submitInputs(values, onSpawnedTerminal)) fixing()
            },
            onConfirm = {
                viewModel.confirm(onSpawnedTerminal)
                fixing()
            },
            onDismiss = viewModel::dismissStep
        )
    }
}

@Composable
private fun LogsBar(
    title: String,
    state: ServiceLogsUiState,
    onClose: () -> Unit,
    onToggle: () -> Unit,
    onRestart: () -> Unit,
    modifier: Modifier = Modifier
) {
    Box(
        modifier
            .fillMaxWidth()
            .padding(start = 16.dp, end = 16.dp, top = 16.dp, bottom = 8.dp)
            .height(44.dp)
    ) {
        GlassCapsuleButton(
            text = stringResource(R.string.logs_close),
            onClick = onClose,
            modifier = Modifier.align(Alignment.CenterStart)
        )
        Text(
            text = title,
            style = LpmTheme.typography.headline,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier
                .align(Alignment.Center)
                .padding(horizontal = 96.dp)
        )
        Box(Modifier.align(Alignment.CenterEnd)) {
            if (state.pending) {
                ActivityIndicator(size = ActivityIndicatorSize.Small)
            } else if (state.ended != null) {
                GlassCapsuleButton(
                    text = stringResource(
                        if (state.ended.restarting == null) {
                            R.string.logs_restart
                        } else {
                            R.string.service_row_start_now
                        }
                    ),
                    onClick = onRestart,
                    textStyle = LpmTheme.typography.headline
                )
            } else {
                GlassCapsuleButton(
                    text = stringResource(
                        if (state.running) R.string.logs_stop else R.string.logs_start
                    ),
                    onClick = onToggle,
                    textStyle = LpmTheme.typography.headline
                )
            }
        }
    }
}

/** iOS opens it at the medium detent. */
private const val SHEET_HEIGHT = 0.55f

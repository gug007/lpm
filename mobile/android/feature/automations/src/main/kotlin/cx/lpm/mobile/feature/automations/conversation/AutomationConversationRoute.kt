package cx.lpm.mobile.feature.automations.conversation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.stringResource
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation3.runtime.NavKey
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.core.navigation.AutomationRunKey
import cx.lpm.mobile.core.navigation.TerminalKey
import cx.lpm.mobile.feature.automations.AutomationsSlots
import cx.lpm.mobile.feature.automations.FollowupComposer
import cx.lpm.mobile.feature.automations.R
import cx.lpm.mobile.feature.automations.ReadAloudRequest
import cx.lpm.mobile.feature.automations.format.automationOtherRunHint
import cx.lpm.mobile.feature.automations.ui.AutomationAskCard
import cx.lpm.mobile.feature.automations.ui.LiveOutputPolling
import cx.lpm.mobile.feature.automations.ui.UpdateFailedAlert

/** A run's conversation wired to its ViewModel, the composer and the reader. */
@Composable
fun AutomationConversationRoute(
    key: AutomationRunKey,
    onNavigate: (NavKey) -> Unit,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
    slots: AutomationsSlots = AutomationsSlots(),
    viewModel: AutomationConversationViewModel =
        hiltViewModel<AutomationConversationViewModel, AutomationConversationViewModel.Factory>(
            creationCallback = { it.create(key) }
        )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    LaunchedEffect(key) { viewModel.load() }
    LiveOutputPolling(running = state.running, poll = viewModel::loadLiveOutput)
    val navigate by rememberUpdatedState(onNavigate)
    LaunchedEffect(state.startedAgain) {
        if (!state.startedAgain) return@LaunchedEffect
        viewModel.openedStarted()
        navigate(AutomationRunKey(key.project, key.jobId, AUTOMATION_LIVE_RUN, key.session))
    }
    val title = state.job?.displayName ?: stringResource(R.string.detail_title)
    val placeholder = state.otherRun?.let(::automationOtherRunHint) ?: stringResource(
        when {
            state.sending -> R.string.chat_running_placeholder
            state.waiting -> R.string.chat_answer_placeholder
            else -> R.string.chat_reply_placeholder
        }
    )
    val haptics = LocalHapticFeedback.current

    val sourceId = { message: MessageUi -> "${key.project}\n${key.jobId}:${message.at}" }

    // An agent's new tab opens by itself only for someone still looking at the run.
    val shown = remember { booleanArrayOf(true) }
    DisposableEffect(Unit) { onDispose { shown[0] = false } }

    AutomationConversationScreen(
        state = state,
        onBack = onBack,
        modifier = modifier,
        onStop = {
            haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
            viewModel.stop()
        },
        onWatch = { onNavigate(AutomationRunKey(key.project, key.jobId, it, key.session)) },
        onRunAgain = {
            haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
            viewModel.runAgain()
        },
        onContinue = {
            haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
            viewModel.continueInTerminal()
        },
        speechBar = slots.speechBar,
        askCard = { ask ->
            AutomationAskCard(
                ask = ask,
                whenText = state.askWhen[ask.id].orEmpty(),
                busy = state.answering,
                error = state.askError,
                onAnswer = { viewModel.answer(ask.id, it) },
                onDismiss = { viewModel.dismiss(ask.id) }
            )
        },
        reading = { message -> slots.blockReading(sourceId(message)) },
        onUserScroll = slots.readingFollow()?.leave ?: {},
        onSendCheck = viewModel::send,
        readAloud = { message ->
            slots.readAloudButton(
                ReadAloudRequest(
                    sourceId = sourceId(message),
                    title = title,
                    subtitle = viewModel.projectLabel,
                    markdown = message.output,
                    session = key.session
                )
            )
        },
        fixRows = { prompt ->
            slots.fixRows(
                key.session,
                key.project,
                R.string.chat_fix_detail,
                { prompt },
                { if (shown[0]) onNavigate(TerminalKey(key.project, it.id, key.session)) }
            )
        },
        composer = {
            slots.followupComposer(
                FollowupComposer(
                    session = key.session,
                    composerId = "automation:${key.project}:${key.jobId}:${key.rootAt}",
                    project = key.project,
                    label = state.job?.displayName ?: key.jobId,
                    disabled = state.sending,
                    placeholder = placeholder,
                    onSend = viewModel::send
                )
            )
        }
    )

    state.followupError?.let { error ->
        LpmAlert(
            title = stringResource(R.string.chat_send_failed),
            message = error,
            buttons = listOf(AlertButton(stringResource(R.string.ok), AlertRole.Cancel)),
            onDismissRequest = viewModel::dismissFollowupError
        )
    }
    state.error?.let { UpdateFailedAlert(it, viewModel::dismissError) }
}

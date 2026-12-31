package cx.lpm.mobile.feature.automations.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.BlockReading
import cx.lpm.mobile.core.designsystem.component.GlassCapsuleButton
import cx.lpm.mobile.core.designsystem.component.GlassIconButton
import cx.lpm.mobile.core.designsystem.component.ListCard
import cx.lpm.mobile.core.designsystem.component.LpmTopBar
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AutomationAsk
import cx.lpm.mobile.feature.automations.R

/**
 * One run of an automation as a conversation (iOS `AutomationConversationView`): its
 * turns top to bottom, a reply on its way or the run's live output at the end, the
 * reader's mini player over the reply box ([speechBar], with the block it's speaking
 * highlighted and followed through [reading]; [onUserScroll] hears the reader drag the
 * conversation) and the reply box ([composer]) for an agent's run, or [fixRows] under a
 * command that failed.
 */
@Composable
fun AutomationConversationScreen(
    state: AutomationConversationUiState,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
    onStop: () -> Unit = {},
    onWatch: (Long) -> Unit = {},
    onRunAgain: () -> Unit = {},
    onContinue: () -> Unit = {},
    speechBar: @Composable () -> Unit = {},
    reading: @Composable (MessageUi) -> BlockReading? = { null },
    onUserScroll: () -> Unit = {},
    onSendCheck: (String) -> Unit = {},
    askCard: @Composable (AutomationAsk) -> Unit = {},
    readAloud: @Composable (MessageUi) -> Unit = {},
    fixRows: @Composable (prompt: String) -> Unit = {},
    composer: @Composable () -> Unit = {}
) {
    Column(
        modifier
            .fillMaxSize()
            .background(LpmTheme.colors.systemGroupedBackground)
            .imePadding()
    ) {
        LpmTopBar(
            title = state.job?.displayName ?: stringResource(R.string.chat_title),
            leading = {
                GlassIconButton(
                    icon = painterResource(DesignR.drawable.ic_arrow_back_ios_new),
                    contentDescription = stringResource(R.string.back),
                    onClick = onBack
                )
            },
            trailing = {
                if (state.canStop) {
                    GlassCapsuleButton(
                        text = stringResource(R.string.chat_stop),
                        onClick = onStop,
                        enabled = !state.here.stopping && !state.answering,
                        color = LpmTheme.colors.red
                    )
                }
            }
        )
        state.otherRun?.let { run ->
            OtherRunBar(run, onWatch = { onWatch(state.otherRoot ?: AUTOMATION_LIVE_RUN) })
        }
        FollowingColumn(
            returnToEnd = state.pendingMessage != null,
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth(),
            onUserDrag = onUserScroll
        ) {
            Column(
                Modifier.padding(start = 16.dp, end = 16.dp, top = 24.dp, bottom = 16.dp),
                verticalArrangement = Arrangement.spacedBy(24.dp)
            ) {
                state.messages.forEach { message ->
                    key(message.at) {
                        AutomationMessage(
                            message = message,
                            reading = reading(message),
                            readAloud = { readAloud(message) },
                            sending = state.sending,
                            onSendCheck = onSendCheck,
                            askCard = askCard
                        )
                    }
                }
                val pending = state.pendingMessage
                val olderMacsRun =
                    state.here.running && state.here.run == null && state.live.isNotEmpty()
                if (pending != null) {
                    ReplyUnderWay(pending, state)
                } else if (state.liveRunGoes || olderMacsRun) {
                    LiveRunBody(state)
                }
                state.fixPrompt?.let { prompt -> ListCard { fixRows(prompt) } }
                state.runActions?.let { AutomationRunActions(it, onRunAgain, onContinue) }
                state.runAsks.forEach { ask -> key(ask.id) { askCard(ask) } }
            }
        }
        speechBar()
        if (state.showsComposer) composer()
    }
}

package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.CARRY_ON
import cx.lpm.mobile.core.model.ConversationHeld
import cx.lpm.mobile.core.model.ConversationItem.Kind
import cx.lpm.mobile.core.model.ConversationLimit
import cx.lpm.mobile.core.model.ConversationNoticeKind
import cx.lpm.mobile.core.model.ConversationStopRecap
import cx.lpm.mobile.core.model.TurnUndo
import cx.lpm.mobile.core.model.formatDuration
import cx.lpm.mobile.core.ui.providerMeta
import cx.lpm.mobile.feature.terminal.R

/**
 * What happened to the conversation itself, [at] the time it says. A failed request is a
 * card that says the turn stopped, which of the plan's limits it hit, or that it goes on
 * once that resets ([resumed]: it did); a stop is a quiet line; after a compaction the agent
 * no longer sees what's above, which a band says. Under the last entry ([next]), with the
 * agent idle, each offers the next step. [after]: how long the stopped turn ran, in seconds.
 * [meter]: the context meter, on the newest compacted notice. [recap]: where a stopped
 * turn had got to, drawn as a card in place of the line.
 */
@Composable
internal fun ConversationNoticeView(
    notice: Kind.Notice,
    after: Int?,
    next: Boolean,
    actions: ConversationActions,
    modifier: Modifier = Modifier,
    meter: ConversationMeterState? = null,
    recap: ConversationStopRecap? = null,
    resumed: Boolean = false,
    at: Long? = null
) {
    var notSent by remember { mutableStateOf(false) }
    val carryOn = { if (!actions.onSend(CARRY_ON)) notSent = true }
    when (notice.notice) {
        ConversationNoticeKind.Compacted -> ConversationCompacted(modifier, meter, actions)

        ConversationNoticeKind.Error -> {
            val limited = next && ConversationLimit.reads(notice.text)
            if (limited) LaunchedEffect(Unit) { actions.onLimitCard() }
            val waits = if (limited) actions.heldUp() as? ConversationHeld.Limit else null
            val move = if (limited) actions.limitMove() else null
            if (resumed || waits != null) {
                ConversationLimitWait(
                    notice.text,
                    at = waits?.at.takeUnless { resumed },
                    move,
                    actions,
                    modifier
                )
            } else {
                val steps = @Composable {
                    if (next) {
                        ConversationLimitActions(
                            move,
                            actions,
                            ConversationLimitInstead(
                                stringResource(R.string.conversation_try_again),
                                carryOn
                            ),
                            Modifier.padding(top = 4.dp),
                            resets = true
                        )
                    }
                }
                if (ConversationLimit.reads(notice.text)) {
                    ConversationLimited(
                        notice.text,
                        at,
                        providerMeta(actions.provider).short,
                        modifier,
                        steps
                    )
                } else {
                    ConversationFailedCard(
                        tone = LpmTheme.colors.red,
                        icon = DesignR.drawable.ic_warning_fill,
                        title = stringResource(R.string.conversation_request_failed),
                        detail = notice.text,
                        modifier = modifier,
                        actions = steps
                    )
                }
            }
        }

        ConversationNoticeKind.Interrupted -> {
            val who = actions.agent ?: stringResource(R.string.conversation_the_agent)
            val said = if (after != null) {
                stringResource(
                    R.string.conversation_stopped_after,
                    who,
                    formatDuration(after.toLong())
                )
            } else {
                stringResource(R.string.conversation_stopped, who)
            }
            if (recap != null) {
                ConversationStopRecapCard(recap, said, next, carryOn, actions.onRewind, modifier) {
                    val edited = { recap.changes?.files.orEmpty().map { it.path } }
                    TurnUndo.of(recap.prompt, edited)?.let {
                        ConversationUndoTurnButton(it, actions, held = false)
                    }
                }
            } else {
                Stopped(said, next, carryOn, modifier)
            }
        }

        ConversationNoticeKind.Background, null -> Text(
            text = notice.text,
            modifier = modifier.fillMaxWidth().padding(vertical = 2.dp),
            style = LpmTheme.typography.footnote,
            color = LpmTheme.colors.secondaryLabel,
            textAlign = TextAlign.Center
        )
    }
    if (notSent) {
        LpmAlert(
            title = stringResource(R.string.conversation_not_sent),
            message = stringResource(R.string.conversation_not_sent_detail),
            buttons = listOf(
                AlertButton(stringResource(R.string.conversation_ok), AlertRole.Cancel)
            ),
            onDismissRequest = { notSent = false }
        )
    }
}

@Composable
private fun Stopped(
    said: String,
    next: Boolean,
    onContinue: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    Row(
        modifier.fillMaxWidth().padding(vertical = 2.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = said,
            style = LpmTheme.typography.footnote,
            color = colors.secondaryLabel
        )
        if (next) {
            LinkButton(
                text = stringResource(R.string.conversation_continue),
                onClick = onContinue,
                textStyle = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.SemiBold)
            )
        }
    }
}

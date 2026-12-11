package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationHeld
import cx.lpm.mobile.core.model.ConversationItem.Kind
import cx.lpm.mobile.core.model.ConversationLimit
import cx.lpm.mobile.core.model.ConversationNoticeKind
import cx.lpm.mobile.core.model.ConversationStopRecap
import cx.lpm.mobile.core.model.TurnUndo
import cx.lpm.mobile.core.model.formatDuration
import cx.lpm.mobile.feature.terminal.R

/** What the agent is told to pick up where it left off. */
internal const val CARRY_ON = "continue"

/**
 * What happened to the conversation itself. A failed request is a card that says the
 * turn stopped, or that it goes on once the plan's limit resets ([resumed]: it did); a stop is a quiet line; after a compaction the agent no longer sees
 * what's above, which a band says. Under the last entry ([next]), with the agent idle,
 * each offers the next step. [after]: how long the stopped turn ran, in seconds.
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
    resumed: Boolean = false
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
                Failed(
                    notice.text,
                    next,
                    carryOn,
                    actions.onShowTerminal,
                    modifier,
                    limitActions = move?.let {
                        {
                            ConversationLimitActions(
                                it,
                                actions,
                                ConversationLimitInstead(
                                    stringResource(R.string.conversation_try_again),
                                    carryOn
                                ),
                                Modifier.padding(top = 4.dp)
                            )
                        }
                    }
                )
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
                    TurnUndo.of(recap.prompt)?.let {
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
private fun Failed(
    text: String,
    next: Boolean,
    onTryAgain: () -> Unit,
    onShowTerminal: () -> Unit,
    modifier: Modifier = Modifier,
    limitActions: (@Composable () -> Unit)? = null
) {
    val colors = LpmTheme.colors
    Row(
        modifier
            .fillMaxWidth()
            .height(IntrinsicSize.Min)
            .clip(RoundedCornerShape(10.dp))
            .background(colors.red.copy(alpha = 0.07f))
    ) {
        Box(Modifier.width(2.dp).fillMaxHeight().background(colors.red))
        Column(
            Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    painter = painterResource(DesignR.drawable.ic_warning_fill),
                    contentDescription = null,
                    tint = colors.red,
                    modifier = Modifier.size(16.dp)
                )
                Text(
                    text = stringResource(R.string.conversation_request_failed),
                    style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
                    color = colors.label
                )
            }
            SelectionContainer {
                Text(
                    text = text,
                    style = LpmTheme.typography.footnote,
                    color = colors.secondaryLabel
                )
            }
            if (limitActions != null) {
                limitActions()
            } else if (next) {
                Row(
                    Modifier.padding(top = 4.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    CapsuleButton(
                        text = stringResource(R.string.conversation_try_again),
                        onClick = onTryAgain
                    )
                    LinkButton(
                        text = stringResource(R.string.conversation_show_terminal),
                        onClick = onShowTerminal,
                        color = colors.secondaryLabel,
                        textStyle = LpmTheme.typography.footnote.copy(
                            fontWeight = FontWeight.SemiBold
                        )
                    )
                }
            }
        }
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

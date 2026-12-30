package cx.lpm.mobile.feature.terminal

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.PlainIconButton
import cx.lpm.mobile.core.designsystem.theme.ActionTint
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.HandoffAgent
import cx.lpm.mobile.core.model.LimitStop
import cx.lpm.mobile.core.ui.LimitContinuesRow
import cx.lpm.mobile.core.ui.limitWhenWords
import cx.lpm.mobile.core.ui.tickingNow

private val Shape = RoundedCornerShape(14.dp)
private const val CLOCK_TICK_MS = 60_000L

/**
 * Above the composer when a Claude tab stopped at a usage limit (iOS
 * `TerminalLimitStopBar`), as the desktop's bar: which account ran out, when it resets,
 * and the account the conversation can carry on with, moved only on a tap. With no
 * account to offer, Claude can continue by itself at the reset, or one of `agents` now;
 * where only one model ran out, another model can. [awakeNote] says whether the Mac will
 * be awake for what is set. `otherAccounts` lists the Mac's
 * accounts to pick another from.
 */
@Composable
internal fun TerminalLimitStopBar(
    stop: LimitStop,
    canContinue: Boolean,
    onContinue: (LimitStop.Offer) -> Unit,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
    otherAccounts: (@Composable ColumnScope.() -> Unit)? = null,
    agents: List<HandoffAgent> = emptyList(),
    onContinueIn: (HandoffAgent) -> Unit = {},
    onSwitchModel: () -> Unit = {},
    onContinueAtReset: (all: Boolean) -> Unit = {},
    onCancelContinue: (LimitStop.Continues) -> Unit = {},
    awakeNote: @Composable (LimitStop.Continues, now: Long) -> Unit = { _, _ -> }
) {
    val now = tickingNow(periodMs = CLOCK_TICK_MS)
    if (!stop.holds(now.toDouble())) return
    val tone = checkNotNull(ActionTint.of(if (stop.kind == "model") "amber" else "red"))
        .accent(LpmTheme.colors.isDark)
    val offer = stop.offer.takeIf { canContinue }
    val reset = stop.reset(now.toDouble())
    val ink = LpmTheme.colors.label
    Column(
        modifier
            .fillMaxWidth()
            .padding(horizontal = 10.dp, vertical = 8.dp)
            .clip(Shape)
            .background(tone.copy(alpha = 0.06f))
            .border(1.dp, tone.copy(alpha = 0.4f), Shape)
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Top) {
            Box(Modifier.padding(top = 6.dp).size(6.dp).background(tone, CircleShape))
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(
                    text = buildAnnotatedString {
                        withStyle(SpanStyle(fontWeight = FontWeight.SemiBold)) {
                            append(stop.headline)
                        }
                        if (reset.isNotEmpty()) {
                            withStyle(SpanStyle(color = ink.copy(alpha = 0.6f))) {
                                append(" · $reset")
                            }
                        }
                    },
                    style = LpmTheme.typography.footnote,
                    color = ink
                )
                Text(
                    text = stop.detail(now.toDouble()),
                    style = LpmTheme.typography.caption1,
                    color = ink.copy(alpha = 0.55f)
                )
            }
            PlainIconButton(
                icon = painterResource(DesignR.drawable.ic_close),
                contentDescription = stringResource(R.string.terminal_limit_dismiss),
                onClick = onDismiss,
                tint = ink.copy(alpha = 0.6f),
                iconSize = 12.dp,
                frame = 24.dp
            )
        }
        stop.switchTo?.let { LimitModelButton(it, onSwitchModel) }
        stop.continues?.let { set ->
            LimitContinuesRow(set.at, now, onCancel = { onCancelContinue(set) })
            awakeNote(set, now)
        }
        val at = stop.continuesAt(moves = offer != null)
        if (at != null) {
            LimitBarButton(
                stringResource(R.string.terminal_limit_continue_when, limitWhenWords(at, now)),
                onClick = { onContinueAtReset(false) }
            )
            stop.alike?.let {
                LimitBarButton(
                    pluralStringResource(R.plurals.terminal_limit_all_agents, it, it),
                    onClick = { onContinueAtReset(true) },
                    plain = true
                )
            }
        }
        if (offer == null) {
            // A model that can take over leaves the agents all to the menu.
            val firstAgent = agents.firstOrNull().takeIf { stop.switchTo == null }
            if (firstAgent != null) {
                LimitBarButton(
                    stringResource(R.string.terminal_limit_continue_in, firstAgent.name),
                    plain = at != null || stop.continues != null,
                    onClick = { onContinueIn(firstAgent) }
                )
            }
            val others = agents.filter { it != firstAgent }
            if (others.isNotEmpty()) {
                OtherChoices(stringResource(R.string.terminal_limit_other_agent)) {
                    others.forEach { agent ->
                        ContextMenuItem(
                            title = stringResource(R.string.terminal_limit_continue_in, agent.name),
                            onClick = { onContinueIn(agent) }
                        )
                    }
                }
            }
        }
        if (offer != null) {
            LimitBarButton(
                stringResource(R.string.terminal_limit_continue, offer.label),
                onClick = { onContinue(offer) }
            )
            if (otherAccounts != null) {
                OtherChoices(stringResource(R.string.terminal_limit_other_account), otherAccounts)
            }
        }
    }
}

@Composable
private fun OtherChoices(label: String, choices: @Composable ColumnScope.() -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
        LinkButton(
            text = label,
            onClick = { open = true },
            color = LpmTheme.colors.label.copy(alpha = 0.7f),
            textStyle = LpmTheme.typography.footnote
        )
        ContextMenu(expanded = open, onDismissRequest = { open = false }, content = choices)
    }
}

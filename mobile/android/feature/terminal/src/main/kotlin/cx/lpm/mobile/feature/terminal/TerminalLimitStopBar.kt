package cx.lpm.mobile.feature.terminal

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.PlainIconButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.HandoffAgent
import cx.lpm.mobile.core.model.LimitStop
import cx.lpm.mobile.core.ui.tickingNow

/** The desktop's `--accent-red` and `--accent-amber`, dark and light. */
private val Red = Color(0xFFF87171)
private val Amber = Color(0xFFFBBF24)
private val LightRed = Color(0xFFEF4444)
private val LightAmber = Color(0xFFF59E0B)
private val Shape = RoundedCornerShape(14.dp)
private const val CLOCK_TICK_MS = 60_000L

/**
 * Above the composer when a Claude tab stopped at a usage limit (iOS
 * `TerminalLimitStopBar`), as the desktop's bar: which account ran out, when it resets,
 * and the account the conversation can carry on with, moved only on a tap. With no
 * account to offer, one of `agents` can continue it. `otherAccounts` lists the Mac's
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
    onContinueIn: (HandoffAgent) -> Unit = {}
) {
    val now = tickingNow(periodMs = CLOCK_TICK_MS)
    if (!stop.holds(now.toDouble())) return
    val dark = LpmTheme.colors.isDark
    val tone = when {
        stop.kind == "model" -> if (dark) Amber else LightAmber
        else -> if (dark) Red else LightRed
    }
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
        val firstAgent = agents.firstOrNull()
        if (offer == null && firstAgent != null) {
            PrimaryChoice(stringResource(R.string.terminal_limit_continue_in, firstAgent.name)) {
                onContinueIn(firstAgent)
            }
            val others = agents.drop(1)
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
            PrimaryChoice(stringResource(R.string.terminal_limit_continue, offer.label)) {
                onContinue(offer)
            }
            if (otherAccounts != null) {
                OtherChoices(stringResource(R.string.terminal_limit_other_account), otherAccounts)
            }
        }
    }
}

@Composable
private fun PrimaryChoice(text: String, onClick: () -> Unit) {
    Text(
        text = text,
        style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
        color = LpmTheme.colors.systemBackground,
        textAlign = TextAlign.Center,
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .background(LpmTheme.colors.label)
            .clickable(onClick = onClick)
            .padding(vertical = 9.dp)
    )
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

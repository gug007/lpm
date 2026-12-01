package cx.lpm.mobile.feature.git.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuDivider
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.component.ContextMenuSectionHeader
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.PlainIconButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AILimitReply
import cx.lpm.mobile.core.model.AIRetry
import cx.lpm.mobile.core.model.ClaudeAccounts
import cx.lpm.mobile.core.ui.tickingNow
import cx.lpm.mobile.feature.git.R

private const val CLOCK_TICK_MS = 60_000L

/** The desktop's `--accent-red` and `--accent-amber`, light and dark (iOS `ActionTint`). */
private val RedLight = Color(0xFFEF4444)
private val RedDark = Color(0xFFF87171)
private val AmberLight = Color(0xFFF59E0B)
private val AmberDark = Color(0xFFFBBF24)

/**
 * In a sheet whose AI run stopped at its Claude account's limit (iOS `AILimitSection`),
 * as the desktop's strip: which account ran out and when it resets, one button for the
 * way on, and the Mac's other accounts and agents behind Other. Nothing is sent until a
 * tap.
 */
@Composable
internal fun AILimitSection(
    reply: AILimitReply,
    context: AILimitContext,
    busy: Boolean,
    onRetry: (AIRetry) -> Unit,
    onDismiss: () -> Unit,
    onAppear: () -> Unit,
    verb: String = stringResource(R.string.git_ai_limit_verb)
) {
    val haptics = LocalHapticFeedback.current
    val appear by rememberUpdatedState(onAppear)
    LaunchedEffect(Unit) { appear() }
    LaunchedEffect(reply) { haptics.performHapticFeedback(HapticFeedbackType.Reject) }
    val now = tickingNow(periodMs = CLOCK_TICK_MS).toDouble()
    val stop = reply.stop
    val colors = LpmTheme.colors
    val tone = when {
        stop.kind == "model" -> if (colors.isDark) AmberDark else AmberLight
        else -> if (colors.isDark) RedDark else RedLight
    }
    // The accounts Other offers: only while switching is on, never for a hold.
    val accounts = context.accounts?.takeIf {
        it.hasAdded && it.switching.active && (stop.offer != null || stop.kind == "model")
    }
    val primary = reply.primary(verb, context.pinned)
    val agents = if (primary?.retry?.agent == null) reply.agents else reply.agents.drop(1)
    val reset = stop.reset(now)
    ListSection {
        Column(
            Modifier
                .fillMaxWidth()
                .background(tone.copy(alpha = 0.08f))
                .padding(horizontal = 16.dp, vertical = 14.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.Top
            ) {
                Box(Modifier.width(22.dp), contentAlignment = Alignment.Center) {
                    Icon(
                        painter = painterResource(
                            if (stop.kind ==
                                "hold"
                            ) {
                                DesignR.drawable.ic_pause_circle
                            } else {
                                DesignR.drawable.ic_speed
                            }
                        ),
                        contentDescription = null,
                        tint = tone,
                        modifier = Modifier.size(20.dp)
                    )
                }
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    Text(
                        text = buildAnnotatedString {
                            withStyle(SpanStyle(fontWeight = FontWeight.SemiBold)) {
                                append(stop.headline)
                            }
                            if (reset.isNotEmpty()) {
                                withStyle(SpanStyle(color = colors.secondaryLabel)) {
                                    append(" · $reset")
                                }
                            }
                        },
                        style = LpmTheme.typography.subheadline,
                        color = colors.label
                    )
                    Text(
                        text = reply.detail(now, context.pinned),
                        style = LpmTheme.typography.footnote,
                        color = colors.secondaryLabel
                    )
                }
                PlainIconButton(
                    icon = painterResource(DesignR.drawable.ic_close),
                    contentDescription = stringResource(R.string.git_ai_limit_dismiss),
                    onClick = onDismiss,
                    tint = colors.secondaryLabel,
                    iconSize = 12.dp,
                    frame = 24.dp
                )
            }
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                primary?.let { choice ->
                    CapsuleButton(
                        text = choice.label,
                        onClick = { onRetry(choice.retry) },
                        prominent = true,
                        enabled = !busy
                    )
                }
                if (accounts != null || agents.isNotEmpty()) {
                    OtherChoices(accounts, agents, verb, busy, stop.account, onRetry)
                }
            }
        }
    }
}

/** "Other account ▾" or "Other AI ▾": the Mac's accounts to send it on, then its other agents. */
@Composable
private fun OtherChoices(
    accounts: ClaudeAccounts?,
    agents: List<String>,
    verb: String,
    busy: Boolean,
    ranOut: String,
    onRetry: (AIRetry) -> Unit
) {
    var open by remember { mutableStateOf(false) }
    Box {
        CapsuleButton(
            text = stringResource(
                if (accounts !=
                    null
                ) {
                    R.string.git_ai_limit_other_account
                } else {
                    R.string.git_ai_limit_other_ai
                }
            ),
            onClick = { open = true },
            enabled = !busy,
            leading = {
                Icon(
                    painter = painterResource(DesignR.drawable.ic_keyboard_arrow_down),
                    contentDescription = null,
                    tint = if (busy) LpmTheme.colors.tertiaryLabel else LpmTheme.colors.tint,
                    modifier = Modifier.size(16.dp)
                )
            }
        )
        ContextMenu(expanded = open, onDismissRequest = { open = false }) {
            if (accounts != null) {
                ContextMenuSectionHeader(stringResource(R.string.git_ai_limit_on, verb))
                accounts.accounts.forEach { account ->
                    val label = accounts.label(account.id)
                    ContextMenuItem(
                        title = label,
                        onClick = { onRetry(AIRetry(account = account.id, by = label)) },
                        enabled = account.id != ranOut && account.signedIn
                    )
                }
            }
            if (agents.isNotEmpty()) {
                if (accounts != null) ContextMenuDivider()
                ContextMenuSectionHeader(stringResource(R.string.git_ai_limit_write_with))
                agents.forEach { agent ->
                    val name = AIRetry.agentName(agent)
                    ContextMenuItem(
                        title = name,
                        onClick = { onRetry(AIRetry(agent = agent, by = name)) }
                    )
                }
            }
        }
    }
}

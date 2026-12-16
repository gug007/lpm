package cx.lpm.mobile.feature.terminal

import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.link.LinkStatusLine
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentPause
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.AgentSwitchGroup
import cx.lpm.mobile.core.model.GitSnapshot
import cx.lpm.mobile.core.model.SwitchableAgent
import cx.lpm.mobile.core.model.TerminalRun
import cx.lpm.mobile.core.model.formatDuration
import cx.lpm.mobile.core.model.stepAgent
import cx.lpm.mobile.core.ui.BarConnectionLine
import cx.lpm.mobile.core.ui.BarTitle
import cx.lpm.mobile.core.ui.barTitleLineStyle
import kotlin.math.abs
import kotlinx.coroutines.delay

/** The live Mac's agents the title switches between, and where it is now. */
internal class TitleAgents(
    /** Another agent has a tab, so the title offers its menu. */
    val switches: Boolean,
    val project: String,
    val terminalId: String,
    /** The menu's agents, built when it opens or a swipe lands. */
    val groups: () -> List<AgentSwitchGroup>,
    val onOpen: (SwitchableAgent) -> Unit
)

/**
 * A terminal screen's title: the tab's name, how long its agent has been at it
 * above (or the command the Mac will tell the end of), and the project's uncommitted changes below. The connection's status
 * takes the top line whenever the Mac isn't connected. While the Mac has other
 * agents, a tap lists them all, the ones waiting on you first, and a swipe across
 * the title moves to the next or the previous one.
 */
@Composable
internal fun TerminalTitle(
    label: String,
    statusLine: LinkStatusLine?,
    agent: AgentTiming?,
    tells: TerminalRun?,
    git: GitSnapshot?,
    gitLoading: Boolean,
    agents: TitleAgents,
    modifier: Modifier = Modifier
) {
    val switches = agents.switches
    var menuOpen by remember { mutableStateOf(false) }
    val haptics = LocalHapticFeedback.current
    val current by rememberUpdatedState(agents)
    val step = { offset: Int ->
        stepAgent(current.groups(), current.project, current.terminalId, offset)?.let {
            haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
            current.onOpen(it)
        }
    }
    val swipe = with(LocalDensity.current) { SWIPE_DP.dp.toPx() }
    val next = stringResource(R.string.terminal_agents_next)
    val previous = stringResource(R.string.terminal_agents_previous)
    Box(
        modifier = if (switches) {
            modifier
                .pointerInput(agents.terminalId) {
                    var travel = 0f
                    detectHorizontalDragGestures(
                        onDragStart = { travel = 0f },
                        onDragEnd = { if (abs(travel) > swipe) step(if (travel < 0) 1 else -1) }
                    ) { _, amount -> travel += amount }
                }
                .clickableNoIndication(
                    { menuOpen = true },
                    onClickLabel = stringResource(R.string.terminal_agents_open)
                )
                .semantics {
                    customActions = listOf(
                        CustomAccessibilityAction(next) { step(1) != null },
                        CustomAccessibilityAction(previous) { step(-1) != null }
                    )
                }
        } else {
            modifier
        }
    ) {
        BarTitle(
            name = label,
            git = git,
            gitLoading = gitLoading,
            stale = statusLine != null,
            menu = switches
        ) {
            when {
                statusLine != null -> BarConnectionLine(statusLine)
                agent != null -> AgentLine(agent)
                tells != null -> TerminalTellLine(tells)
            }
        }
        if (switches) {
            AgentSwitchMenu(expanded = menuOpen, onDismiss = { menuOpen = false }, agents = agents)
        }
    }
}

private const val SWIPE_DP = 44

/**
 * How long the agent has been at it, with its state named when that isn't plain
 * work, in the state's color when it wants a look.
 */
@Composable
private fun AgentLine(agent: AgentTiming) {
    val colors = LpmTheme.colors
    val textColor = when (agent.state) {
        AgentState.NeedsYou -> colors.orange
        AgentState.Error -> colors.red
        else -> colors.secondaryLabel
    }
    val word = agent.state.label.takeUnless { agent.state == AgentState.Working }
    val elapsed = elapsed(agent.since, agent.until)
    val pause = agent.pause
    Text(
        text = when {
            pause != null -> "${AgentPause.LABEL} · ${pause.shellsLabel}"
            word != null -> "$word · $elapsed"
            else -> elapsed
        },
        style = barTitleLineStyle(FontWeight.SemiBold),
        color = textColor,
        maxLines = 1
    )
}

/** How long it has been since [since], ticking until it froze at [until]. */
@Composable
internal fun elapsed(since: Long, until: Long?): String {
    val now by produceState(until ?: System.currentTimeMillis(), since, until) {
        if (until != null) return@produceState
        while (true) {
            delay(nextTick(value - since))
            value = System.currentTimeMillis()
        }
    }
    return formatDuration((now - since).coerceAtLeast(0) / MILLIS_PER_SECOND)
}

private const val MILLIS_PER_SECOND = 1_000L
private const val SECONDS_PER_MINUTE = 60L
private const val PRECISE_FOR_MILLIS = 3_600_000L

/** Ticks each second while the reading shows seconds (its first hour), then each minute. */
private fun nextTick(elapsed: Long): Long {
    val step = if (elapsed < PRECISE_FOR_MILLIS) {
        MILLIS_PER_SECOND
    } else {
        MILLIS_PER_SECOND * SECONDS_PER_MINUTE
    }
    return step - ((elapsed % step) + step) % step
}

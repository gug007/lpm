package cx.lpm.mobile.feature.projects.list

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.LimitStop
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.ui.LimitContinuesRow
import cx.lpm.mobile.core.ui.agentLimitTint
import cx.lpm.mobile.core.ui.limitWhenWords
import cx.lpm.mobile.core.ui.tickingNow
import cx.lpm.mobile.feature.projects.R

/** The problems under a deck's stopped agents, by status key, and what their buttons do. */
class DeckProblems(
    val project: String,
    val problems: Map<String, AgentProblem>,
    val actions: AgentTabActions
)

/** What stands under [row] while it is stopped on a problem nobody has opened yet. */
@Composable
internal fun StoppedAgentProblem(row: ProjectAgentRow, deck: DeckProblems) {
    val terminal = row.stoppedTerminal ?: return
    val problem = deck.problems[row.id] ?: return
    val haptics = LocalHapticFeedback.current
    LaunchedEffect(row.id, row.since) {
        deck.actions.readProblem(deck.project, terminal, row.since ?: 0)
    }
    if (problem.text == null && !problem.tellable) return
    AgentProblemCard(
        problem = problem,
        limited = row.limit != null,
        actions = deck.actions,
        onTryAgain = {
            haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
            deck.actions.tryAgain(row, deck.project, terminal)
        },
        modifier = Modifier.padding(start = 10.dp, end = 10.dp, bottom = 10.dp)
    )
}

/**
 * Under an agent that stopped on a problem: what it says went wrong, and the way to have
 * it go on from here. Trying again on an account at its limit only fails again, so that
 * offers the reset, another account or model instead: the desktop sidebar's
 * SidebarAgentProblem.
 */
@Composable
internal fun AgentProblemCard(
    problem: AgentProblem,
    limited: Boolean,
    actions: AgentTabActions,
    onTryAgain: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val tone = if (limited) agentLimitTint else colors.red
    val shape = RoundedCornerShape(12.dp)
    Column(
        modifier
            .fillMaxWidth()
            .background(tone.copy(alpha = 0.08f), shape)
            .border(1.dp, tone.copy(alpha = 0.3f), shape)
            .padding(10.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Text(
            text = problem.text ?: stringResource(R.string.agent_problem_unsaid),
            style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.Medium),
            color = colors.label,
            maxLines = PROBLEM_LINES,
            overflow = TextOverflow.Ellipsis
        )
        val tab = problem.tab
        if (tab != null && problem.tellable) {
            AgentProblemWays(tab, problem, actions, onTryAgain)
        }
        problem.error?.let {
            Text(text = it, style = LpmTheme.typography.footnote, color = colors.red)
        }
    }
}

/**
 * The ways on from a plan's limit: by itself once it resets, or now on another account or
 * model. With none of them, or for any other problem, another try.
 */
@Composable
private fun AgentProblemWays(
    tab: TerminalInfo,
    problem: AgentProblem,
    actions: AgentTabActions,
    onTryAgain: () -> Unit
) {
    val stop = problem.stop
    val now = tickingNow(enabled = stop != null, periodMs = MINUTE_MS)
    if (stop == null || !stop.holds(now.toDouble()) || !stop.hasWays) {
        WayButton(R.string.agent_try_again, enabled = !problem.trying, onClick = onTryAgain)
        return
    }
    val continues = stop.continues
    val at = stop.continueAt
    if (continues != null) {
        LimitContinuesRow(continues.at, now, onCancel = { actions.cancelContinue(continues) })
    } else if (at != null) {
        WayButton(R.string.agent_limit_continue_when, limitWhenWords(at, now)) {
            actions.continueAtReset(tab)
        }
    }
    stop.switchTo?.let { to ->
        WayButton(R.string.agent_limit_switch_to, to.label) { actions.continueWithModel(tab) }
    }
    stop.offer?.let { offer ->
        WayButton(R.string.agent_limit_continue_on, offer.label) {
            actions.switchAccount(tab, offer)
        }
    }
}

private val LimitStop.hasWays: Boolean
    get() = continues != null || continueAt != null || switchTo != null || offer != null

@Composable
private fun WayButton(
    text: Int,
    vararg args: String,
    enabled: Boolean = true,
    onClick: () -> Unit
) = CapsuleButton(
    text = stringResource(text, *args),
    onClick = onClick,
    enabled = enabled,
    textStyle = LpmTheme.typography.subheadline,
    overflow = TextOverflow.Ellipsis
)

private const val PROBLEM_LINES = 4
private const val MINUTE_MS = 60_000L

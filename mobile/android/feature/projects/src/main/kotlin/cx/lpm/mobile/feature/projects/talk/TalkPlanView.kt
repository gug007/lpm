package cx.lpm.mobile.feature.projects.talk

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.TalkKind
import cx.lpm.mobile.core.model.TalkPlan
import cx.lpm.mobile.core.model.TalkVerb
import cx.lpm.mobile.core.model.TalkWhen
import cx.lpm.mobile.core.model.TalkWhenChoice
import cx.lpm.mobile.feature.projects.R

/**
 * What the plan's rows and buttons do. A row's change names its part of a plan of
 * several, or `null` for the plan itself.
 */
@Immutable
internal class TalkPlanActions(
    val setProject: (String, Int?) -> Unit = { _, _ -> },
    val setAgent: (String, Int?) -> Unit = { _, _ -> },
    val setModel: (String, Int?) -> Unit = { _, _ -> },
    val setEffort: (String, Int?) -> Unit = { _, _ -> },
    val setLabel: (String, Int?) -> Unit = { _, _ -> },
    val setPrompt: (String, Int?) -> Unit = { _, _ -> },
    val setTab: (String, Int?) -> Unit = { _, _ -> },
    val setWhen: (TalkWhenChoice, Int?) -> Unit = { _, _ -> },
    val setAt: (Long, Int?) -> Unit = { _, _ -> },
    val setStepVerb: (Int, TalkVerb, Int?) -> Unit = { _, _, _ -> },
    /** A service ticked or cleared in a step's list; `null` picks every service. */
    val toggleStepService: (Int, String?, Int?) -> Unit = { _, _, _ -> },
    val moveStep: (Int, Int, Int?) -> Unit = { _, _, _ -> },
    val addStep: (Int?) -> Unit = {},
    val removeStep: (Int, Int?) -> Unit = { _, _ -> },
    val dropPart: (Int) -> Unit = {},
    val startChange: () -> Unit = {},
    val approve: () -> Unit = {}
)

/**
 * The plan the Mac made of the sentence, a step a row (iOS `TalkPlanView`), each open to
 * a change before Approve sends it back. Where the Mac takes changes said, the sentence
 * offers one, and the subtitle says what the last one did.
 */
@Composable
internal fun TalkPlanView(
    plan: TalkPlan,
    state: TalkUiState,
    actions: TalkPlanActions,
    onClose: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val type = LpmTheme.typography
    val talk = state.talk
    val running = talk.running
    Column(modifier, verticalArrangement = Arrangement.spacedBy(18.dp)) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    text = if (plan.kind == TalkKind.Parts) {
                        pluralStringResource(
                            R.plurals.talk_parts_title,
                            plan.parts.size,
                            plan.parts.size
                        )
                    } else {
                        stringResource(R.string.talk_plan_title)
                    },
                    style = type.title3.copy(fontWeight = FontWeight.Bold),
                    color = colors.label,
                    modifier = Modifier
                        .weight(1f)
                        .alignByBaseline()
                )
                Text(
                    text = plan.stepCount,
                    style = type.subheadline,
                    color = colors.secondaryLabel,
                    modifier = Modifier.alignByBaseline()
                )
            }
            if (talk.changed.isNotEmpty()) {
                Text(talk.changed, style = type.subheadline, color = colors.secondaryLabel)
            }
        }
        TalkHeard(talk, onChange = actions.startChange.takeIf { talk.changeable && !running })
        if (plan.kind == TalkKind.Parts) {
            TalkPartRows(plan, state, actions)
        } else {
            TalkPlanRows(plan, part = null, candidates = talk.candidates, state, actions)
        }
        Column(
            Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(4.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            talk.runError?.let {
                Text(it, style = type.footnote, color = colors.red, textAlign = TextAlign.Center)
            }
            val footnote = footnote(plan, state)
            if (footnote.isEmpty()) {
                Spacer(Modifier.height(8.dp))
            } else {
                Text(
                    text = footnote,
                    style = type.footnote,
                    color = colors.secondaryLabel,
                    modifier = Modifier.padding(bottom = 8.dp)
                )
            }
            TalkSheetButton(
                text = stringResource(
                    if (plan.later) R.string.talk_schedule else R.string.talk_approve
                ),
                onClick = actions.approve,
                prominent = true,
                enabled = plan.canRun && !running
            )
            TalkSheetButton(text = stringResource(R.string.cancel), onClick = onClose)
        }
    }
}

/** One plan's rows, for its kind; [part] names a part of a plan of several. */
@Composable
internal fun TalkPlanRows(
    plan: TalkPlan,
    part: Int?,
    candidates: List<String>,
    state: TalkUiState,
    actions: TalkPlanActions
) {
    when (plan.kind) {
        TalkKind.Agent -> TalkAgentRows(plan, part, candidates, state, actions)
        TalkKind.Send -> TalkSendRows(plan, part, state, actions)
        TalkKind.Steps -> TalkStepRows(plan, part, state, actions)
        TalkKind.Parts -> Unit
    }
}

/** The line over Approve: what Approve will do when it isn't plain, else nothing. */
@Composable
private fun footnote(plan: TalkPlan, state: TalkUiState): String = when {
    plan.kind == TalkKind.Agent && plan.whenRun == TalkWhen.At -> if (plan.project.isEmpty()) {
        stringResource(R.string.talk_saves_automation)
    } else {
        stringResource(R.string.talk_saves_automation_in, state.projectTitle(plan.project))
    }

    plan.kind == TalkKind.Send && plan.whenRun == TalkWhen.Done -> stringResource(
        R.string.talk_waits_turn
    )

    plan.kind == TalkKind.Send && plan.whenRun == TalkWhen.At -> stringResource(
        R.string.talk_waits_send_later
    )

    else -> ""
}

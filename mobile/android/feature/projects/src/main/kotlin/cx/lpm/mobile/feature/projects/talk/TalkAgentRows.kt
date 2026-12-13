package cx.lpm.mobile.feature.projects.talk

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.PlainTextField
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.TalkPlace
import cx.lpm.mobile.core.model.TalkPlan
import cx.lpm.mobile.core.ui.providerMeta
import cx.lpm.mobile.core.ui.tint
import cx.lpm.mobile.feature.projects.R

/**
 * A new agent's plan (iOS `TalkAgentRows`): which project (a tap on one the sentence
 * could mean), the copy's name, which agent on which model, when (once a time is said)
 * and what it's told.
 */
@Composable
internal fun TalkAgentRows(
    plan: TalkPlan,
    part: Int?,
    candidates: List<String>,
    state: TalkUiState,
    actions: TalkPlanActions
) {
    val colors = LpmTheme.colors
    val running = state.talk.running
    val offering = plan.project.isEmpty() && candidates.isNotEmpty()
    Column {
        TalkPlanRow(
            icon = painterResource(DesignR.drawable.ic_library_add),
            iconSize = 19.dp,
            title = plan.placeTitle,
            change = {
                if (!offering) {
                    ChangeMenu(
                        choices = state.projectChoices(candidates),
                        picked = plan.project,
                        enabled = !running,
                        onPick = { actions.setProject(it, part) }
                    )
                }
            }
        ) {
            if (plan.project.isEmpty()) {
                Text(
                    text = stringResource(R.string.talk_which_project),
                    style = TalkPlanValueStyle,
                    color = colors.orange
                )
                if (offering) {
                    TalkCandidates(candidates, state, enabled = !running) {
                        actions.setProject(it, part)
                    }
                }
            } else {
                Text(
                    state.projectTitle(plan.project),
                    style = TalkPlanValueStyle,
                    color = colors.label
                )
            }
        }
        if (plan.place != TalkPlace.Here) {
            NameRow(plan.label, enabled = !running) { actions.setLabel(it, part) }
        }
        TalkPlanRow(
            icon = painterResource(DesignR.drawable.ic_auto_awesome_fill),
            iconSize = 18.dp,
            title = stringResource(R.string.talk_start),
            tint = providerMeta(plan.agent).tint,
            change = {
                ChangeMenu(
                    choices = state.agents,
                    picked = plan.agent,
                    enabled = !running && state.agents.isNotEmpty(),
                    onPick = { actions.setAgent(it, part) }
                )
            }
        ) {
            Text(
                text = plan.startLine(state.agentLabel(plan.agent)),
                style = TalkPlanValueStyle,
                color = colors.label
            )
            TalkModelMenus(
                plan = plan,
                state = state,
                enabled = !running,
                onModel = { actions.setModel(it, part) },
                onEffort = { actions.setEffort(it, part) }
            )
        }
        if (plan.later) TalkWhenRow(plan, part, running, actions)
        TalkPromptRow(plan.prompt, running) { actions.setPrompt(it, part) }
    }
}

/** The copy's or worktree's name; empty takes the one the Mac would give it. */
@Composable
private fun NameRow(label: String, enabled: Boolean, onChange: (String) -> Unit) {
    val focus = LocalFocusManager.current
    TalkPlanRow(
        icon = painterResource(DesignR.drawable.ic_sell),
        iconSize = 19.dp,
        title = stringResource(R.string.talk_name),
        change = {}
    ) {
        PlainTextField(
            value = label,
            onValueChange = { if (enabled) onChange(it) },
            placeholder = stringResource(R.string.talk_name_placeholder),
            textStyle = TalkPlanValueStyle,
            textColor = if (enabled) LpmTheme.colors.label else LpmTheme.colors.secondaryLabel,
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
            keyboardActions = KeyboardActions(onDone = { focus.clearFocus() }),
            modifier = Modifier.fillMaxWidth()
        )
    }
}

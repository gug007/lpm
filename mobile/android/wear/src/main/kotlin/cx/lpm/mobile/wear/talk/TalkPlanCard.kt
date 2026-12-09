package cx.lpm.mobile.wear.talk

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.wear.compose.material3.Icon
import androidx.wear.compose.material3.LocalContentColor
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.Text
import cx.lpm.mobile.core.watch.WatchPlan
import cx.lpm.mobile.core.watch.WatchStep
import cx.lpm.mobile.wear.R
import cx.lpm.mobile.wear.ui.WearColors
import cx.lpm.mobile.wear.ui.stepIcon

/**
 * The plan the Mac made, as the phone's sheet words it (iOS `TalkPlanCard`): how many
 * steps, each with its symbol, the prompt, and what approving will do when it isn't
 * plain. A project or agent no one named is a row that chooses it.
 */
@Composable
fun TalkPlanCard(plan: WatchPlan, onPick: () -> Unit, modifier: Modifier = Modifier) {
    val secondary = MaterialTheme.colorScheme.onSurfaceVariant
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(
            stringResource(R.string.wear_talk_run_plan, plan.title),
            style = MaterialTheme.typography.bodySmall,
            fontWeight = FontWeight.SemiBold
        )
        plan.steps.forEach { step ->
            if (step.missing && plan.pick != null) {
                Row(
                    Modifier
                        .fillMaxWidth()
                        .clickable(role = Role.Button, onClick = onPick),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    StepLine(step, WearColors.orange, Modifier.weight(1f))
                    Icon(
                        painterResource(R.drawable.ic_chevron_right),
                        contentDescription = null,
                        modifier = Modifier.size(18.dp),
                        tint = secondary
                    )
                }
            } else {
                StepLine(step, if (step.missing) WearColors.orange else LocalContentColor.current)
            }
        }
        if (plan.prompt.isNotEmpty()) {
            Text(
                plan.prompt,
                color = secondary,
                style = MaterialTheme.typography.bodySmall,
                fontStyle = FontStyle.Italic
            )
        }
        if (!plan.canRun && plan.pick == null) {
            Text(
                stringResource(R.string.wear_talk_finish_on_phone),
                color = WearColors.orange,
                style = MaterialTheme.typography.bodyExtraSmall
            )
        } else if (plan.footnote.isNotEmpty()) {
            Text(plan.footnote, color = secondary, style = MaterialTheme.typography.bodyExtraSmall)
        }
    }
}

@Composable
private fun StepLine(step: WatchStep, color: Color, modifier: Modifier = Modifier) {
    Row(modifier, verticalAlignment = Alignment.CenterVertically) {
        Icon(
            painterResource(stepIcon(step.icon)),
            contentDescription = null,
            modifier = Modifier.size(16.dp),
            tint = color
        )
        Spacer(Modifier.width(6.dp))
        Text(step.text, color = color, style = MaterialTheme.typography.bodySmall)
    }
}

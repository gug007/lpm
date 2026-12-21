package cx.lpm.mobile.wear.talk

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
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
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.wear.compose.foundation.lazy.TransformingLazyColumnScope
import androidx.wear.compose.foundation.lazy.items
import androidx.wear.compose.material3.Icon
import androidx.wear.compose.material3.LocalContentColor
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.Text
import cx.lpm.mobile.core.watch.WatchPlan
import cx.lpm.mobile.core.watch.WatchStep
import cx.lpm.mobile.wear.R
import cx.lpm.mobile.wear.ui.WearColors
import cx.lpm.mobile.wear.ui.edgeScaled
import cx.lpm.mobile.wear.ui.stepIcon

/**
 * The plan the Mac made, as the phone's sheet words it (iOS `TalkPlanCard`): how many
 * steps, each with its symbol, the prompt, and what approving will do when it isn't
 * plain. A project or agent no one named is a row that chooses it.
 */
fun TransformingLazyColumnScope.talkPlanCard(plan: WatchPlan, onPick: () -> Unit) {
    item {
        Text(
            stringResource(R.string.wear_talk_run_plan, plan.title),
            modifier = Modifier.fillMaxWidth().edgeScaled(this),
            style = MaterialTheme.typography.bodySmall,
            fontWeight = FontWeight.SemiBold,
            textAlign = TextAlign.Center
        )
    }
    items(plan.steps) { step ->
        val row = Modifier.fillMaxWidth().edgeScaled(this)
        if (step.missing && plan.pick != null) {
            Row(
                row.clickable(role = Role.Button, onClick = onPick).padding(horizontal = 8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                StepLine(step, WearColors.orange, Modifier.weight(1f))
                Icon(
                    painterResource(R.drawable.ic_chevron_right),
                    contentDescription = null,
                    modifier = Modifier.size(18.dp),
                    tint = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        } else {
            StepLine(
                step,
                if (step.missing) WearColors.orange else LocalContentColor.current,
                row.padding(horizontal = 8.dp)
            )
        }
    }
    if (plan.prompt.isNotEmpty()) {
        item {
            Text(
                plan.prompt,
                modifier = Modifier.fillMaxWidth().edgeScaled(this),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodySmall,
                fontStyle = FontStyle.Italic,
                textAlign = TextAlign.Center
            )
        }
    }
    val unfinished = !plan.canRun && plan.pick == null
    if (unfinished || plan.footnote.isNotEmpty()) {
        item {
            Text(
                if (unfinished) {
                    stringResource(R.string.wear_talk_finish_on_phone)
                } else {
                    plan.footnote
                },
                modifier = Modifier.fillMaxWidth().edgeScaled(this),
                color = if (unfinished) {
                    WearColors.orange
                } else {
                    MaterialTheme.colorScheme.onSurfaceVariant
                },
                style = MaterialTheme.typography.bodyExtraSmall,
                textAlign = TextAlign.Center
            )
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

package cx.lpm.mobile.core.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentDialogStep

/**
 * Over one of several questions an agent asks at once: which of them it is, and the
 * short name the agent gave it. The desktop's AgentAskStep.
 */
@Composable
internal fun AgentAskStep(step: AgentDialogStep, modifier: Modifier = Modifier) {
    val style = LpmTheme.typography.caption1
    Row(
        modifier.semantics(mergeDescendants = true) {},
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Text(
            text = stringResource(R.string.ui_agent_ask_step, step.number, step.total),
            style = style.copy(fontWeight = FontWeight.Medium),
            color = LpmTheme.colors.orange,
            maxLines = 1,
            modifier = Modifier.alignByBaseline()
        )
        Text(
            text = step.name,
            style = style,
            color = LpmTheme.colors.secondaryLabel,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f, fill = false).alignByBaseline()
        )
    }
}

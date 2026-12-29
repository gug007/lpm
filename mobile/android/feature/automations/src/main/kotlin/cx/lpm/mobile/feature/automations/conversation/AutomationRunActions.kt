package cx.lpm.mobile.feature.automations.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.automations.R

/** What an ended run offers, and whether it can. */
@Immutable
data class RunActionsUi(
    val runAgain: Boolean = false,
    /** Why it can't run again right now. */
    val blocked: String? = null,
    val terminal: Boolean = false,
    /** The project whose new tab the conversation went on in. */
    val continuedIn: String? = null,
    /** Something asked of the automation is still out. */
    val pending: Boolean = false
)

/**
 * What a run's page offers once the run has ended: another go at one that went wrong, and
 * its conversation in a terminal on the Mac.
 */
@Composable
internal fun AutomationRunActions(
    actions: RunActionsUi,
    onRunAgain: () -> Unit,
    onContinue: () -> Unit,
    modifier: Modifier = Modifier
) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            if (actions.runAgain) {
                ActionButton(
                    text = stringResource(R.string.chat_run_again),
                    icon = painterResource(DesignR.drawable.ic_refresh),
                    enabled = !actions.pending && actions.blocked == null,
                    onClick = onRunAgain
                )
            }
            if (actions.terminal) {
                val hint = stringResource(R.string.chat_continue_hint)
                ActionButton(
                    text = stringResource(R.string.chat_continue),
                    icon = painterResource(DesignR.drawable.ic_terminal),
                    enabled = !actions.pending,
                    onClick = onContinue,
                    modifier = Modifier.semantics { onClick(label = hint, action = null) }
                )
            }
        }
        actions.blocked?.let { Note(it) }
        actions.continuedIn?.let { Note(stringResource(R.string.chat_continued, it)) }
    }
}

@Composable
private fun ActionButton(
    text: String,
    icon: Painter,
    enabled: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    CapsuleButton(
        text = text,
        onClick = onClick,
        modifier = modifier,
        enabled = enabled,
        textStyle = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.Medium),
        leading = {
            Icon(
                painter = icon,
                contentDescription = null,
                tint = if (enabled) colors.tint else colors.tertiaryLabel,
                modifier = Modifier.size(18.dp)
            )
        }
    )
}

@Composable
private fun Note(text: String) {
    Text(
        text = text,
        style = LpmTheme.typography.caption1,
        color = LpmTheme.colors.secondaryLabel
    )
}

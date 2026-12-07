package cx.lpm.mobile.core.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.data.push.AgentReminders
import cx.lpm.mobile.core.data.push.RemindLater
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentDialogRead
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import kotlinx.coroutines.launch

/** The reminders question cards set; none where nothing provides them (tests, previews). */
val LocalAgentReminders = staticCompositionLocalOf<AgentReminders?> { null }

/**
 * Under a question card: "Remind me later", then when the reminder comes back once
 * it's set. Offered while the project's waits are heard about at all.
 */
@Composable
internal fun AgentRemindLater(
    read: AgentDialogRead,
    question: String,
    modifier: Modifier = Modifier
) {
    val reminders = LocalAgentReminders.current ?: return
    val due by reminders.due.collectAsStateWithLifecycle()
    val at = due[reminders.id(read)]?.takeIf { it > System.currentTimeMillis() }
    when {
        at != null -> RemindSet(at, modifier)
        reminders.offers(read.project) -> RemindMenu(reminders, read, question, modifier)
    }
}

@Composable
private fun RemindSet(at: Long, modifier: Modifier = Modifier) {
    val colors = LpmTheme.colors
    Row(
        modifier = modifier,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_schedule),
            contentDescription = null,
            tint = colors.secondaryLabel,
            modifier = Modifier.size(16.dp)
        )
        Text(
            text = stringResource(R.string.ui_remind_set, time(at)),
            style = LpmTheme.typography.footnote,
            color = colors.secondaryLabel
        )
    }
}

@Composable
private fun RemindMenu(
    reminders: AgentReminders,
    read: AgentDialogRead,
    question: String,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val typography = LpmTheme.typography
    var open by remember { mutableStateOf(false) }
    var blocked by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val haptics = LocalHapticFeedback.current
    val remind = { choice: RemindLater ->
        scope.launch {
            val set = reminders.remind(read, question, choice)
            blocked = set == null
            if (set != null) haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
        }
        Unit
    }
    Column(modifier, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Box {
            Row(
                modifier = Modifier.clickableNoIndication({ open = true }),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    painter = painterResource(DesignR.drawable.ic_schedule),
                    contentDescription = null,
                    tint = colors.secondaryLabel,
                    modifier = Modifier.size(16.dp)
                )
                Text(
                    text = stringResource(R.string.ui_remind_later),
                    style = typography.footnote,
                    color = colors.secondaryLabel
                )
            }
            ContextMenu(expanded = open, onDismissRequest = { open = false }) {
                ContextMenuItem(
                    title = stringResource(R.string.ui_remind_hour),
                    onClick = { remind(RemindLater.Hour) },
                    icon = painterResource(DesignR.drawable.ic_schedule)
                )
                ContextMenuItem(
                    title = stringResource(R.string.ui_remind_tonight),
                    onClick = { remind(RemindLater.Tonight) },
                    icon = painterResource(DesignR.drawable.ic_bedtime)
                )
            }
        }
        if (blocked) {
            Text(
                text = stringResource(R.string.ui_remind_blocked),
                style = typography.footnote,
                color = colors.red
            )
        }
    }
}

private fun time(millis: Long): String = DateTimeFormatter.ofLocalizedTime(FormatStyle.SHORT)
    .format(Instant.ofEpochMilli(millis).atZone(ZoneId.systemDefault()))

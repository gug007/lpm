package cx.lpm.mobile.feature.automations.conversation

import android.content.ClipData
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.ClipEntry
import androidx.compose.ui.platform.LocalClipboard
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.automations.R
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** Why a finished run's own check failed, and who hears of it. */
@Immutable
data class CheckFailureUi(
    val command: String,
    val exit: String,
    val said: String,
    /** Who [prompt] tells. */
    val agent: String,
    /** Absent for a run no agent made, and once something followed the check. */
    val prompt: String?
)

/**
 * A failed check under its run: the command, how it exited and what it said, with a way
 * to hand it back to the agent whose run it was (iOS `AutomationCheckFailure`).
 */
@Composable
fun CheckFailure(
    check: CheckFailureUi,
    sending: Boolean,
    onSend: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val clipboard = LocalClipboard.current
    val scope = rememberCoroutineScope()
    val haptics = LocalHapticFeedback.current
    var copied by remember { mutableStateOf(false) }
    LaunchedEffect(copied) {
        if (!copied) return@LaunchedEffect
        delay(COPIED_MS)
        copied = false
    }
    Column(
        modifier
            .fillMaxWidth()
            .background(
                LpmTheme.colors.secondarySystemGroupedBackground,
                RoundedCornerShape(14.dp)
            )
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        CheckHeading(check.exit)
        val mono = LpmTheme.typography.footnote.copy(fontFamily = FontFamily.Monospace)
        if (check.command.isNotEmpty()) {
            SelectionContainer { Text(check.command, style = mono) }
        }
        SelectionContainer {
            Text(
                text = check.said.ifEmpty { stringResource(R.string.check_silent) },
                style = LpmTheme.typography.caption1.copy(fontFamily = FontFamily.Monospace),
                color = LpmTheme.colors.secondaryLabel
            )
        }
        if (check.prompt == null && check.said.isEmpty()) return@Column
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            check.prompt?.let { prompt ->
                CapsuleButton(
                    text = stringResource(R.string.check_send, check.agent),
                    enabled = !sending,
                    onClick = {
                        haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                        onSend(prompt)
                    }
                )
            }
            if (check.said.isNotEmpty()) {
                CapsuleButton(
                    text = stringResource(
                        if (copied) R.string.chat_copied else R.string.check_copy
                    ),
                    onClick = {
                        val clip = ClipEntry(ClipData.newPlainText(null, check.said))
                        scope.launch { clipboard.setClipEntry(clip) }
                        copied = true
                        haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                    }
                )
            }
        }
    }
}

@Composable
private fun CheckHeading(exit: String) {
    Row(
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_close),
            contentDescription = null,
            tint = LpmTheme.colors.red,
            modifier = Modifier.size(16.dp)
        )
        Text(
            text = stringResource(R.string.check_failed),
            style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
            color = LpmTheme.colors.red
        )
        Spacer(Modifier.weight(1f))
        Text(exit, style = LpmTheme.typography.footnote, color = LpmTheme.colors.secondaryLabel)
    }
}

private const val COPIED_MS = 1_500L

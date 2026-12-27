package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.Alignment
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.LimitStop
import cx.lpm.mobile.core.ui.R as UiR
import cx.lpm.mobile.core.ui.limitWhenWords
import cx.lpm.mobile.feature.terminal.R
import java.time.Instant
import java.time.ZoneId
import kotlinx.coroutines.delay

/**
 * Lets a conversation a usage limit [stop]ped go on by itself once it resets, as the limit
 * bar does, or takes that back (the desktop's ConversationLimitReset).
 */
@Composable
internal fun ConversationLimitReset(
    stop: LimitStop,
    onContinue: () -> Unit,
    onCancel: (LimitStop.Continues) -> Unit
) {
    if (stop.kind != "limit") return
    val at = stop.continues?.at ?: stop.continueAt ?: return
    val haptics = LocalHapticFeedback.current
    val now = nowUntil(at)
    val moment = limitWhenWords(at, now)
    val continues = stop.continues
    if (continues != null) {
        val footnote = LpmTheme.typography.footnote
        Row(
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = stringResource(UiR.string.ui_limit_continues_when, moment),
                style = footnote,
                color = LpmTheme.colors.secondaryLabel
            )
            LinkButton(
                text = stringResource(UiR.string.ui_cancel),
                onClick = {
                    haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                    onCancel(continues)
                },
                textStyle = footnote.copy(fontWeight = FontWeight.SemiBold)
            )
        }
    } else if (at > now) {
        CapsuleButton(
            text = stringResource(R.string.terminal_limit_continue_when, moment),
            onClick = {
                haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                onContinue()
            }
        )
    }
}

/** The time as far as [at]'s words go: they change at midnight, and end at [at]. */
@Composable
private fun nowUntil(at: Long): Long {
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val now by produceState(System.currentTimeMillis(), lifecycle, at) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            while (true) {
                val current = System.currentTimeMillis()
                value = current
                val midnight = Instant.ofEpochMilli(current).atZone(ZoneId.systemDefault())
                    .toLocalDate().plusDays(1).atStartOfDay(ZoneId.systemDefault())
                    .toInstant().toEpochMilli()
                delay((if (at > current) minOf(at, midnight) else midnight) - current)
            }
        }
    }
    return now
}

package cx.lpm.mobile.feature.speech.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.MinTouchTarget
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.speech.R

/** An icon-only control of the reader, named [label]; dimmed while it can't be used. */
@Composable
internal fun SpeechTransportButton(
    label: String,
    tint: Color,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    icon: @Composable (Color) -> Unit
) {
    val haptics = LocalHapticFeedback.current
    Box(
        modifier
            .size(MinTouchTarget)
            .clickableNoIndication(
                enabled = enabled,
                onClick = {
                    haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                    onClick()
                }
            )
            .semantics { contentDescription = label },
        contentAlignment = Alignment.Center
    ) {
        icon(if (enabled) tint else LpmTheme.colors.tertiaryLabel)
    }
}

/** A sentence skip, or SF Symbols' `gobackward.15` / `goforward.15` for a clip. */
@Composable
internal fun SpeechSkipIcon(forward: Boolean, seekable: Boolean, tint: Color) {
    if (!seekable) {
        Icon(
            painter = painterResource(if (forward) NEXT else PREVIOUS),
            contentDescription = null,
            tint = tint,
            modifier = Modifier.size(38.dp)
        )
        return
    }
    Box(contentAlignment = Alignment.Center) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_replay),
            contentDescription = null,
            tint = tint,
            modifier = Modifier
                .size(34.dp)
                .graphicsLayer { if (forward) scaleX = -1f }
        )
        Text(
            text = stringResource(R.string.speech_skip_seconds),
            style = SkipDigits,
            color = tint,
            modifier = Modifier.padding(top = 4.dp)
        )
    }
}

private val NEXT = DesignR.drawable.ic_skip_next_fill
private val PREVIOUS = DesignR.drawable.ic_skip_previous_fill
private val SkipDigits = TextStyle(fontSize = 11.sp, fontWeight = FontWeight.Bold)

package cx.lpm.mobile.feature.speech.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.dropShadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.shadow.Shadow
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.DpOffset
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.MinTouchTarget
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.speech.R

/**
 * Over the mini player once the reader has scrolled away from what's read: brings the
 * sentence back into view and keeps it there.
 */
@Composable
internal fun BackToReadingChip(onClick: () -> Unit, modifier: Modifier = Modifier) {
    val colors = LpmTheme.colors
    val haptics = LocalHapticFeedback.current
    Box(
        modifier
            .height(MinTouchTarget)
            .clickableNoIndication(
                onClick = {
                    haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                    onClick()
                }
            ),
        contentAlignment = Alignment.Center
    ) {
        Row(
            Modifier
                .height(ChipHeight)
                .dropShadow(CircleShape, ChipShadow)
                .background(colors.menuBackground, CircleShape)
                .border(1.dp, colors.label.copy(alpha = 0.08f), CircleShape)
                .padding(horizontal = 14.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(
                painter = painterResource(DesignR.drawable.ic_my_location),
                contentDescription = null,
                tint = colors.tint,
                modifier = Modifier.size(16.dp)
            )
            Text(
                text = stringResource(R.string.speech_back_to_reading),
                style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
                color = colors.tint,
                maxLines = 1
            )
        }
    }
}

private val ChipHeight = 34.dp
private val ChipShadow =
    Shadow(8.dp, Color.Black.copy(alpha = 0.15f), offset = DpOffset(0.dp, 3.dp))

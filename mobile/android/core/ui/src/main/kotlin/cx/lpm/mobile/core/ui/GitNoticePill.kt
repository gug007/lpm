package cx.lpm.mobile.core.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.git.GitNextStep
import cx.lpm.mobile.core.data.git.GitNotice
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/**
 * What a finished Git op says, over whatever is on screen. A discard the Mac kept a copy of
 * ends in Undo, which hands [onUndo] that copy's id; a push ends in what usually comes next,
 * which goes to [onNext].
 */
@Composable
fun GitNoticePill(
    notice: GitNotice,
    onUndo: (id: String) -> Unit,
    onNext: (GitNextStep) -> Unit,
    modifier: Modifier = Modifier
) {
    Row(
        modifier = modifier
            .background(notice.ground, NoticeShape)
            .border(1.dp, Color.White.copy(alpha = 0.15f), NoticeShape)
            .padding(
                start = 14.dp,
                end = if (notice.hasButton) 5.dp else 14.dp,
                top = if (notice.hasButton) 5.dp else 8.dp,
                bottom = if (notice.hasButton) 5.dp else 8.dp
            )
            .semantics { liveRegion = LiveRegionMode.Polite },
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (notice.busy) {
            ActivityIndicator(size = ActivityIndicatorSize.Small, color = Color.White)
        } else {
            Icon(
                painter = painterResource(DesignR.drawable.ic_check_circle_fill),
                contentDescription = null,
                tint = Color.White,
                modifier = Modifier.size(16.dp)
            )
        }
        Column(
            Modifier.weight(1f, fill = false),
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            Text(
                text = notice.text,
                style = LpmTheme.typography.footnote,
                color = Color.White,
                maxLines = if (notice.hasButton) 1 else 2
            )
            notice.detail?.let {
                Text(
                    text = it,
                    style = LpmTheme.typography.caption1,
                    color = Color.White.copy(alpha = 0.8f)
                )
            }
        }
        val undo = notice.undo
        val next = notice.next
        if (undo != null) {
            NoticeButton(stringResource(R.string.ui_undo)) { onUndo(undo) }
        } else if (next != null) {
            NoticeButton(next.label) { onNext(next) }
        }
    }
}

/** Undo, or what comes next: a white capsule at the banner's end. */
@Composable
private fun NoticeButton(text: String, onClick: () -> Unit) {
    val haptics = LocalHapticFeedback.current
    LinkButton(
        text = text,
        onClick = {
            haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
            onClick()
        },
        modifier = Modifier
            .background(Color.White, CircleShape)
            .padding(horizontal = 12.dp, vertical = 4.dp),
        color = Color.Black,
        textStyle = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.SemiBold)
    )
}

/** More to read needs more than the glass over what's under it. */
private val GitNotice.ground: Color
    get() = Color.Black.copy(alpha = if (detail == null) 0.6f else 0.85f)

/** A capsule around one line, and still round corners around more. */
private val NoticeShape = RoundedCornerShape(18.dp)

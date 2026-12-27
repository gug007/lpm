package cx.lpm.mobile.core.designsystem.component

import android.content.ClipData
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.ClipEntry
import androidx.compose.ui.platform.LocalClipboard
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** Copies [clip] from an icon called [label], which turns to a check for a moment. */
@Composable
internal fun MarkdownCopyButton(
    label: String,
    clip: () -> ClipData,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val clipboard = LocalClipboard.current
    val haptics = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    var copied by remember { mutableStateOf(false) }
    LaunchedEffect(copied) {
        if (copied) {
            delay(COPIED_MS)
            copied = false
        }
    }
    Box(
        modifier
            .size(32.dp)
            .clip(CircleShape)
            .clickable(role = Role.Button) {
                scope.launch { clipboard.setClipEntry(ClipEntry(clip())) }
                haptics.performHapticFeedback(HapticFeedbackType.Confirm)
                copied = true
            },
        contentAlignment = Alignment.Center
    ) {
        Icon(
            painter = painterResource(
                if (copied) R.drawable.ic_check else R.drawable.ic_content_copy
            ),
            contentDescription = if (copied) {
                stringResource(R.string.markdown_code_copied)
            } else {
                label
            },
            tint = if (copied) colors.green else colors.secondaryLabel,
            modifier = Modifier.size(14.dp)
        )
    }
}

private const val COPIED_MS = 1_500L

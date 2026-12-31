package cx.lpm.mobile.core.designsystem.component

import android.content.ClipData
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.ClipEntry
import androidx.compose.ui.platform.LocalClipboard
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.R
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** An action row called [label] that copies [text], and says so for a moment. */
@Composable
fun CopyRow(label: String, text: String) {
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
    ButtonRow(
        text = if (copied) stringResource(R.string.markdown_code_copied) else label,
        icon = painterResource(if (copied) R.drawable.ic_check else R.drawable.ic_content_copy),
        onClick = {
            scope.launch {
                clipboard.setClipEntry(ClipEntry(ClipData.newPlainText(label, text)))
            }
            haptics.performHapticFeedback(HapticFeedbackType.Confirm)
            copied = true
        }
    )
}

private const val COPIED_MS = 1_500L

package cx.lpm.mobile.feature.terminal.conversation

import android.content.ClipData
import android.content.Context
import android.content.Intent
import androidx.annotation.DrawableRes
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.hapticfeedback.HapticFeedback
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.ClipEntry
import androidx.compose.ui.platform.LocalClipboard
import androidx.compose.ui.platform.LocalHapticFeedback
import cx.lpm.mobile.core.designsystem.R as DesignR
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private const val COPIED_MS = 1_500L

/** Puts plain text on the clipboard, as a long-press menu's Copy does. */
@Composable
internal fun rememberCopy(): (String) -> Unit {
    val clipboard = LocalClipboard.current
    val scope = rememberCoroutineScope()
    return remember(clipboard, scope) {
        { text ->
            scope.launch { clipboard.setClipEntry(ClipEntry(ClipData.newPlainText(null, text))) }
        }
    }
}

/** A Copy button's: it copies with a tap felt, then shows a check for a moment ([copied]). */
@Stable
internal class CopyFlash(private val put: (String) -> Unit, private val haptics: HapticFeedback) {
    var copied by mutableStateOf(false)
        private set

    /** The check while [copied], else the copy icon. */
    @get:DrawableRes
    val icon: Int
        get() = if (copied) DesignR.drawable.ic_check else DesignR.drawable.ic_content_copy

    fun copy(text: String) {
        put(text)
        haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
        copied = true
    }

    internal suspend fun settle() {
        if (!copied) return
        delay(COPIED_MS)
        copied = false
    }
}

@Composable
internal fun rememberCopyFlash(): CopyFlash {
    val copy = rememberCopy()
    val haptics = LocalHapticFeedback.current
    val flash = remember(copy, haptics) { CopyFlash(copy, haptics) }
    LaunchedEffect(flash, flash.copied) { flash.settle() }
    return flash
}

/** The share sheet for [text]. */
internal fun Context.shareText(text: String) {
    val send = Intent(Intent.ACTION_SEND)
        .setType("text/plain")
        .putExtra(Intent.EXTRA_TEXT, text)
    startActivity(Intent.createChooser(send, null))
}

package cx.lpm.mobile.feature.terminal.conversation

import android.text.format.DateFormat
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import java.util.Date

/** The time of day [at] as the phone's clock words it, "8:05 PM"; null without one. */
@Composable
internal fun rememberClockTime(at: Long?): String? {
    val context = LocalContext.current
    return remember(at, context) { at?.let { DateFormat.getTimeFormat(context).format(Date(it)) } }
}

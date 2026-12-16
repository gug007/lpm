package cx.lpm.mobile.core.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue

/**
 * Asks to post notifications when something was just asked for that comes as one:
 * Android's dialog while it can still show, else [onDeny], which also hears a no.
 */
@Composable
fun rememberAskToNotify(onDeny: () -> Unit): () -> Unit {
    val (access, request) = rememberNotificationAccess()
    val deny by rememberUpdatedState(onDeny)
    var asked by remember { mutableStateOf(false) }
    LaunchedEffect(asked, access) {
        if (!asked || access == NotificationAccess.NotDetermined) return@LaunchedEffect
        asked = false
        if (access == NotificationAccess.Denied) deny()
    }
    return {
        asked = true
        if (access == NotificationAccess.NotDetermined) request()
    }
}

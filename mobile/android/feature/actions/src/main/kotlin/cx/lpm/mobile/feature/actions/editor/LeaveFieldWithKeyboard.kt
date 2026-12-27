package cx.lpm.mobile.feature.actions.editor

import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.isImeVisible
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalFocusManager

/** Closing the keyboard also leaves the field it typed in, as it does on iOS. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun LeaveFieldWithKeyboard() {
    val focus = LocalFocusManager.current
    val keyboard = WindowInsets.isImeVisible
    var wasOpen by remember { mutableStateOf(false) }
    LaunchedEffect(keyboard) {
        if (wasOpen && !keyboard) focus.clearFocus()
        wasOpen = keyboard
    }
}

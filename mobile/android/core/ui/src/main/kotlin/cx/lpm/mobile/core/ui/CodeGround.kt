package cx.lpm.mobile.core.ui

import androidx.compose.ui.graphics.Color
import cx.lpm.mobile.core.designsystem.theme.LpmColors

/** The ground under a command, a file or a diff in the conversation. */
val LpmColors.codeGround: Color
    get() = if (isDark) Color.Black.copy(alpha = 0.28f) else label.copy(alpha = 0.05f)

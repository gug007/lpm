package cx.lpm.mobile.core.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/**
 * Small words that warn: a usage window about to run out, a computer that has to stay
 * awake. The desktop's `--accent-amber-text`.
 */
val warnTextColor: Color
    @Composable get() = if (LpmTheme.colors.isDark) Color(0xFFFBBF24) else Color(0xFFB45309)

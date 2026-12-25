package cx.lpm.mobile.feature.automations.ui

import androidx.compose.foundation.layout.padding
import androidx.compose.material3.LocalContentColor
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.MarkdownText
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/**
 * What an agent wrote under its question, formatted like its messages and quieter: this is
 * what gets read before the answer (iOS `AutomationAskDetails`).
 */
@Composable
fun AskDetails(text: String, modifier: Modifier = Modifier) {
    CompositionLocalProvider(LocalContentColor provides LpmTheme.colors.secondaryLabel) {
        MarkdownText(text, modifier.padding(top = 4.dp))
    }
}

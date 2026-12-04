package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.designsystem.theme.appDarkTheme
import cx.lpm.mobile.core.model.AppearanceMode
import cx.lpm.mobile.core.model.ConversationDensity

/**
 * How a conversation looks: with the app, or always light or dark, laid out by
 * [density]. The terminal keeps its own theme. One call for every choice, so changing it
 * keeps the conversation where it was rather than drawing it anew.
 */
@Composable
internal fun ConversationTheme(
    appearance: AppearanceMode,
    density: ConversationDensity,
    content: @Composable () -> Unit
) {
    LpmTheme(darkTheme = appearance.isDark(appDarkTheme())) {
        CompositionLocalProvider(LocalConversationDensity provides density, content = content)
    }
}

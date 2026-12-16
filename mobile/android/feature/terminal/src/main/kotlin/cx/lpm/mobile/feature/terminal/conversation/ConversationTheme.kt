package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.designsystem.theme.appDarkTheme
import cx.lpm.mobile.core.model.ConversationDensity
import cx.lpm.mobile.core.model.ConversationViewMode

/**
 * How a conversation looks: with the app's appearance, laid out by [density] and
 * showing what [view] says. The terminal keeps its own theme. One call for every choice,
 * so changing it keeps the conversation where it was rather than drawing it anew.
 */
@Composable
internal fun ConversationTheme(
    density: ConversationDensity,
    view: ConversationViewMode,
    content: @Composable () -> Unit
) {
    LpmTheme(darkTheme = appDarkTheme()) {
        CompositionLocalProvider(
            LocalConversationDensity provides density,
            LocalConversationView provides view,
            content = content
        )
    }
}

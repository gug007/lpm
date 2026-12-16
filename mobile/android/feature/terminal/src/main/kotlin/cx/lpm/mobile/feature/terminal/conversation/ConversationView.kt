package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.staticCompositionLocalOf
import cx.lpm.mobile.core.model.ConversationViewMode

/** How much of the agent's work the chat shows (the "…" menu's View › Chat View). */
internal val LocalConversationView = staticCompositionLocalOf { ConversationViewMode.Normal }

/** Steps, thoughts and edits draw open until the reader shuts them. */
@Composable
@ReadOnlyComposable
internal fun detailedChat(): Boolean =
    LocalConversationView.current == ConversationViewMode.Detailed

package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.compositionLocalOf

/**
 * The agents on the list over the composer, by call: their cards in the chat would only
 * repeat it, so they fold to their headings (iOS `listedConversationAgents`).
 */
internal val LocalListedAgents = compositionLocalOf { emptySet<String>() }

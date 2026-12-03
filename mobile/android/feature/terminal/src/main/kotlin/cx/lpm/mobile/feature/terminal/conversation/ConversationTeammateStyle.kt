package cx.lpm.mobile.feature.terminal.conversation

import cx.lpm.mobile.core.designsystem.component.markdownPlainText
import cx.lpm.mobile.core.model.ConversationTeammateMessage

/** Its first words on one line: the line it gave, else the start of what it wrote. */
internal val ConversationTeammateMessage.gist: String
    get() = summary.ifEmpty { markdownPlainText(text) }
        .lines()
        .filter { it.isNotEmpty() }
        .joinToString(" ")

package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.component.SelectionOffer
import cx.lpm.mobile.feature.terminal.R

/**
 * What the menu over words selected in an answer offers, as the desktop's bar over them
 * does: quoting just those, asking about them in a fork, so the chat stays on its task, and
 * keeping them as a to-do; no [onAskAside] for an agent that can't fork, no [onTodo] on a
 * Mac without to-dos.
 */
@Composable
internal fun selectionOffers(
    onQuote: (String) -> Unit,
    onAskAside: ((String) -> Unit)?,
    onTodo: ((String) -> Unit)?
): List<SelectionOffer> {
    val quote = SelectionOffer(stringResource(R.string.conversation_quote_label), onQuote)
    val aside = stringResource(R.string.conversation_ask_aside)
    val todo = stringResource(R.string.conversation_to_todo)
    return listOfNotNull(
        quote,
        onAskAside?.let { SelectionOffer(aside, it) },
        onTodo?.let { SelectionOffer(todo, it) }
    )
}

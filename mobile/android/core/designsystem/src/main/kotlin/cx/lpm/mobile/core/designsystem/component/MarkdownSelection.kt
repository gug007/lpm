package cx.lpm.mobile.core.designsystem.component

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.contextmenu.builder.item
import androidx.compose.foundation.text.contextmenu.data.TextContextMenuData
import androidx.compose.foundation.text.contextmenu.data.TextContextMenuSeparator
import androidx.compose.foundation.text.contextmenu.modifier.appendTextContextMenuComponents
import androidx.compose.foundation.text.contextmenu.provider.LocalTextContextMenuToolbarProvider
import androidx.compose.foundation.text.contextmenu.provider.TextContextMenuDataProvider
import androidx.compose.foundation.text.contextmenu.provider.TextContextMenuProvider
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.text.selection.rememberSelectionState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.focusProperties
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.dp

/** Something the menu over selected words offers besides copying them. */
data class SelectionOffer(val label: String, val onTake: (words: String) -> Unit)

/** Text that selects, whose menu starts with [offers], ahead of the system's own Copy. */
@Composable
internal fun MarkdownSelection(
    offers: List<SelectionOffer>,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit
) {
    if (offers.isEmpty()) {
        SelectionContainer(modifier, content)
        return
    }
    val state = rememberSelectionState()
    val shown by rememberUpdatedState(offers)
    val toolbar = remember { OffersFirstToolbar() }
    val menu = Modifier.appendTextContextMenuComponents {
        val words = state.selectedTexts.joinToString("\n").trim()
        if (words.isEmpty()) return@appendTextContextMenuComponents
        shown.forEach { offer ->
            item(key = OfferKey(offer.label), label = offer.label) {
                state.clear()
                close()
                offer.onTake(words)
            }
        }
    }
    Box(modifier) {
        // Only what's inside a SelectionContainer is handed the system's toolbar.
        SelectionContainer(
            Modifier.size(0.dp).focusProperties { canFocus = false }.clearAndSetSemantics {}
        ) {
            val system = LocalTextContextMenuToolbarProvider.current
            SideEffect { toolbar.system = system }
        }
        CompositionLocalProvider(LocalTextContextMenuToolbarProvider provides toolbar) {
            SelectionContainer(state, menu.fillMaxWidth(), content)
        }
    }
}

internal data class OfferKey(val label: String)

/**
 * The system's toolbar over selected words, which would otherwise put the offers last:
 * after Copy, Select all and what other apps add, behind its overflow.
 */
private class OffersFirstToolbar : TextContextMenuProvider {
    var system: TextContextMenuProvider? = null

    override suspend fun showTextContextMenu(dataProvider: TextContextMenuDataProvider) {
        system?.showTextContextMenu(
            object : TextContextMenuDataProvider by dataProvider {
                override fun data() = offersFirst(dataProvider.data())
            }
        )
    }
}

internal fun offersFirst(menu: TextContextMenuData): TextContextMenuData {
    val (offers, system) = menu.components.partition { it.key is OfferKey }
    if (offers.isEmpty() || system.isEmpty()) return menu
    return TextContextMenuData(offers + TextContextMenuSeparator + system)
}

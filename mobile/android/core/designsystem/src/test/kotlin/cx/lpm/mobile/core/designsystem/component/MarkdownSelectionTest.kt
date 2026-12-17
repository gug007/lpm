package cx.lpm.mobile.core.designsystem.component

import androidx.compose.foundation.text.contextmenu.data.TextContextMenuComponent
import androidx.compose.foundation.text.contextmenu.data.TextContextMenuData
import androidx.compose.foundation.text.contextmenu.data.TextContextMenuItem
import androidx.compose.foundation.text.contextmenu.data.TextContextMenuKeys
import androidx.compose.foundation.text.contextmenu.data.TextContextMenuSeparator
import org.junit.Assert.assertEquals
import org.junit.Test

class MarkdownSelectionTest {
    private fun item(key: Any, label: String) = TextContextMenuItem(key, label) {}

    private fun labels(vararg items: TextContextMenuComponent) =
        offersFirst(TextContextMenuData(items.toList())).components.map {
            (it as? TextContextMenuItem)?.label ?: "|"
        }

    private val copy = item(TextContextMenuKeys.CopyKey, "Copy")
    private val app = item("app", "Read aloud")
    private val quote = item(OfferKey("Quote"), "Quote")
    private val aside = item(OfferKey("Ask Aside"), "Ask Aside")

    @Test
    fun `offers come before the system's items, which keep their order`() {
        assertEquals(
            listOf("Quote", "Ask Aside", "|", "Copy", "|", "Read aloud"),
            labels(copy, TextContextMenuSeparator, app, quote, aside)
        )
    }

    @Test
    fun `a menu with no offers stays as it is`() {
        assertEquals(listOf("Copy", "Read aloud"), labels(copy, app))
    }
}

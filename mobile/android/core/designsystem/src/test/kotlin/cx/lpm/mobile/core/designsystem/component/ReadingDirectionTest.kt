package cx.lpm.mobile.core.designsystem.component

import androidx.compose.ui.unit.LayoutDirection
import org.junit.Assert.assertEquals
import org.junit.Test

class ReadingDirectionTest {
    @Test
    fun `a text reads the way its first letter does`() {
        assertEquals(LayoutDirection.Rtl, readingDirection("مرحبا! هذا هو المتجر."))
        assertEquals(LayoutDirection.Rtl, readingDirection("1. **שלום**, this is the shop"))
        assertEquals(LayoutDirection.Ltr, readingDirection("Hello مرحبا"))
        assertEquals(LayoutDirection.Ltr, readingDirection("日本語"))
        assertEquals(LayoutDirection.Ltr, readingDirection("12 + 3"))
        assertEquals(LayoutDirection.Ltr, readingDirection(""))
    }
}

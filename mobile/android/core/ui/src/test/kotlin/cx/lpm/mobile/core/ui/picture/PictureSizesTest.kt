package cx.lpm.mobile.core.ui.picture

import androidx.compose.ui.geometry.Size
import org.junit.Assert.assertEquals
import org.junit.Test

class PictureSizesTest {
    @Test
    fun `both pictures are drawn at one scale`() {
        val sizes = PictureSizes.of(Size(100f, 100f), Size(200f, 400f), Size(1000f, 200f))
        assertEquals(Size(100f, 200f), sizes.stage)
        assertEquals(Size(50f, 50f), sizes.before)
        assertEquals(Size(100f, 200f), sizes.after)
    }

    @Test
    fun `a small picture isn't enlarged`() {
        val sizes = PictureSizes.of(Size(16f, 16f), Size(32f, 32f), Size(300f, 200f))
        assertEquals(Size(32f, 32f), sizes.stage)
        assertEquals(Size(16f, 16f), sizes.before)
    }
}

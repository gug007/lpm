package cx.lpm.mobile.feature.files.preview

import cx.lpm.mobile.core.model.ProjectFileEntry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ImageStepsTest {
    private fun file(name: String) =
        ProjectFileEntry(name, dir = false, ignored = false, status = null, changed = 0)

    // As the Mac lists a folder: folders first, then natural order.
    private val shots = listOf(
        ProjectFileEntry("old", dir = true, ignored = false, status = null, changed = 0),
        file("1-home.png"),
        file("2-list.PNG"),
        file("notes.md"),
        file("10-done.webp")
    )

    @Test
    fun `steps through the folder's images in the order the Mac lists them`() {
        val steps = ImageSteps.of(shots, "shots", "2-list.PNG")
        assertEquals(ImageSteps(2, 3, "shots/1-home.png", "shots/10-done.webp"), steps)
        assertEquals("2 / 3", steps?.label)
    }

    @Test
    fun `stops at the first and last image`() {
        assertNull(ImageSteps.of(shots, "shots", "1-home.png")?.previous)
        assertNull(ImageSteps.of(shots, "shots", "10-done.webp")?.next)
    }

    @Test
    fun `names the neighbours the way the folder was listed`() {
        assertEquals("1-home.png", ImageSteps.of(shots, "", "2-list.PNG")?.previous)
        assertEquals(
            "/tmp/run/1-home.png",
            ImageSteps.of(shots, "/tmp/run", "2-list.PNG")?.previous
        )
        assertEquals("/1-home.png", ImageSteps.of(shots, "/", "2-list.PNG")?.previous)
    }

    @Test
    fun `an image alone, or a file not listed, has no steps`() {
        assertNull(ImageSteps.of(listOf(file("only.png"), file("readme.md")), "", "only.png"))
        assertNull(ImageSteps.of(shots, "shots", "gone.png"))
    }

    @Test
    fun `lists the project's folder, else the Mac's when it lists folders outside projects`() {
        assertEquals("shots", ImageSteps.folder("shots/a.png", "/r/shots/a.png", outside = true))
        assertEquals("", ImageSteps.folder("a.png", null, outside = false))
        assertEquals("/tmp/run", ImageSteps.folder(null, "/tmp/run/a.png", outside = true))
        assertNull(ImageSteps.folder(null, "/tmp/run/a.png", outside = false))
        assertNull(ImageSteps.folder(null, "~/run/a.png", outside = true))
    }

    @Test
    fun `knows the desktop viewer's image types`() {
        assertTrue(
            listOf("a.png", "b.JPG", "c.jpeg", "d.svg", "e.heic", "f.tiff").all(ImageSteps::isImage)
        )
        assertTrue(listOf("a.pdf", "b.mp4", "c", "d.md").none(ImageSteps::isImage))
    }
}

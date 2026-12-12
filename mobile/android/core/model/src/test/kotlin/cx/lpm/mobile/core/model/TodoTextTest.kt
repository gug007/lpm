package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Test

/** A to-do's images (iOS `TodoTextTests`): named "Image N" as the desktop's chips read. */
class TodoTextTest {
    private val shot = "/var/folders/T/TemporaryItems/Screenshot 2026-12-12 at 22.08.png"
    private val clip = "/var/folders/T/clipboard-h1.png"
    private val quotedShot = "\"$shot\""

    private fun todo(text: String) = Todo(
        id = "a",
        project = "",
        text = text,
        status = Todo.Status.Todo,
        agent = "",
        tab = "",
        createdAt = 0,
        updatedAt = 0,
        runAt = 0,
        doneAt = 0,
        rank = 0
    )

    @Test
    fun `the title names each image the way its chip reads`() {
        assertEquals(
            "Reopen closed tabs with ⌘⇧T Image 1",
            todo("Reopen closed tabs with ⌘⇧T $quotedShot\nmore").title
        )
        assertEquals("Image 1 Image 2 why?", todo("$clip  $quotedShot why?").title)
    }

    @Test
    fun `words, relative paths and other files stay as written`() {
        assertEquals(
            "Add retries to the webhook",
            todo("Add retries to the webhook\n\nRetry 3 times.").title
        )
        assertEquals(
            "Fix docs/logo.png and \"/tmp/notes.txt\" now",
            todo("Fix docs/logo.png and \"/tmp/notes.txt\" now").title
        )
        assertEquals(emptyList<String>(), todo("\"/tmp/a b.png\"x and /tmp/c.PNG,").images)
    }

    @Test
    fun `the detail names its images on from the title's`() {
        val t = todo("$clip What's off?\nCompare with $quotedShot\nand $clip")
        assertEquals("Image 1 What's off?", t.title)
        assertEquals("Compare with Image 2\nand Image 3", t.detail)
        assertEquals(listOf(clip, shot, clip), t.images)
    }

    @Test
    fun `a quoted path reads its escapes`() {
        assertEquals(
            listOf("/T/it\"s \\ a.jpeg"),
            TodoText.images("see \"/T/it\\\"s \\\\ a.jpeg\" now")
        )
        assertEquals(
            listOf("C:\\Users\\me\\shot.png", "C:\\Users\\me\\a b.webp"),
            TodoText.images("C:\\Users\\me\\shot.png and \"C:\\\\Users\\\\me\\\\a b.webp\"")
        )
    }

    @Test
    fun `parts keep the words around an image`() {
        assertEquals(
            listOf(
                TodoText.Part("See ", null, 0),
                TodoText.Part(clip, clip, 1),
                TodoText.Part(" now", null, 0)
            ),
            TodoText.parts("See $clip now")
        )
    }
}

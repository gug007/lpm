package cx.lpm.mobile.core.model

import cx.lpm.mobile.core.model.ChangedPicture.Side
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ChangedPictureTest {
    private fun picture(
        status: String = "modified",
        oldPath: String? = null,
        review: PictureReview = PictureReview.Working
    ) = ChangedPicture("storefront", "public/logo.png", status, oldPath, review)

    @Test
    fun `only a picture is shown as one`() {
        assertTrue(ChangedPicture.names("a/Shot.PNG"))
        assertTrue(ChangedPicture.names("favicon.ico"))
        assertFalse(ChangedPicture.names("logo.svg"))
        assertFalse(ChangedPicture.names("archive.zip"))
        assertFalse(ChangedPicture.names("png"))
    }

    @Test
    fun `an added or deleted picture has one version`() {
        assertEquals(listOf(Side.New), picture("added").sides)
        assertEquals(listOf(Side.New), picture("untracked").sides)
        assertEquals(listOf(Side.Old), picture("deleted").sides)
        assertEquals(listOf(Side.Old, Side.New), picture("renamed").sides)
    }

    @Test
    fun `each review says which it is`() {
        val renamed = picture("renamed", "logo.png", PictureReview.Commit("abc123"))
        val commit = renamed.wire(Side.Old)
        assertEquals("commit", commit.string("from"))
        assertEquals("abc123", commit.string("commit"))
        assertEquals("old", commit.string("side"))
        assertEquals("logo.png", commit.string("oldPath"))
        assertEquals("logo.png", renamed.name(Side.Old))
        val pr = picture(review = PictureReview.PullRequest(42)).wire(Side.New)
        assertEquals("pr", pr.string("from"))
        assertEquals(42, pr.int("number"))
        assertEquals("branch", picture(review = PictureReview.Branch).wire(Side.New).string("from"))
        assertEquals("working", picture().wire(Side.New).string("from"))
    }
}

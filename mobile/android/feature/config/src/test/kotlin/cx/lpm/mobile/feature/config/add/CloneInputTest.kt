package cx.lpm.mobile.feature.config.add

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The cases are the desktop's (`cloneInput.test.ts`). */
class CloneInputTest {
    private val https = "https://github.com/acme/storefront.git"

    @Test
    fun `reads addresses and whole commands`() {
        mapOf(
            https to https,
            "git clone $https" to https,
            "  $ git clone $https\n" to https,
            "git clone \"$https\"" to https,
            "git clone --depth 1 $https shop" to https,
            "git clone $https && cd storefront" to https,
            "git clone $https\r\ncd storefront\nnpm install" to https,
            "git clone git@github.com:acme/storefront.git" to
                "git@github.com:acme/storefront.git",
            "git clone ssh://git@example.com:2222/team/app.git" to
                "ssh://git@example.com:2222/team/app.git",
            "git clone github.com/acme/storefront" to "https://github.com/acme/storefront",
            "github.com/acme/storefront" to "https://github.com/acme/storefront",
            "git.example.com:8443/team/app.git" to "https://git.example.com:8443/team/app.git",
            "git@github.com:acme/storefront.git" to "git@github.com:acme/storefront.git"
        ).forEach { (text, url) -> assertEquals(text, CloneInput(url, ""), cloneInput(text)) }
    }

    @Test
    fun `keeps a command's branch`() {
        listOf(
            "git clone -b release/2.0 $https",
            "git clone --branch release/2.0 --single-branch $https",
            "git clone $https --branch=release/2.0"
        ).forEach { assertEquals(it, CloneInput(https, "release/2.0"), cloneInput(it)) }
    }

    @Test
    fun `an owner and a repository are GitHub's`() {
        assertEquals("https://github.com/acme/storefront", cloneInput("acme/storefront").url)
        assertEquals("https://github.com/Acme-Inc/shop.js", cloneInput(" Acme-Inc/shop.js ").url)
    }

    @Test
    fun `knows what the Mac can clone`() {
        listOf(
            "acme/storefront",
            "github.com/acme/storefront",
            https,
            "git@github.com:acme/storefront.git",
            "git clone ssh://git@example.com:2222/team/app.git"
        ).forEach { assertTrue(it, cloneInput(it).isRepository) }
        listOf(
            "",
            "storefront",
            "~/code/app.git",
            "/srv/app.git",
            "git clone storefront",
            "https://",
            "https://x.com/a;b"
        ).forEach { assertFalse(it, cloneInput(it).isRepository) }
    }

    @Test
    fun `leaves anything else alone`() {
        listOf(
            "",
            "storefront",
            "acme/..",
            "src/app/main",
            "-x/app",
            "git clone",
            "git clone storefront",
            "~/code/app.git",
            "/srv/app.git"
        ).forEach { assertEquals(it, CloneInput(it, ""), cloneInput(it)) }
    }

    @Test
    fun `the clone lands in a folder named after the project`() {
        assertEquals(
            CloneDestination("/Users/ana/Projects/storefront", null),
            CloneDestination.of("/Users/ana/Projects", listOf("docs"), "storefront")
        )
        assertEquals("/srv", CloneDestination.of("/", emptyList(), "srv")?.path)
        assertNull(CloneDestination.of("", emptyList(), "storefront"))
        assertNull(CloneDestination.of("/Users/ana", emptyList(), ""))
    }

    @Test
    fun `a folder already there is named as the Mac spells it`() {
        assertEquals(
            "/Users/ana/Projects/Storefront",
            CloneDestination.of("/Users/ana/Projects/", listOf("docs", "Storefront"), "storefront")
                ?.taken
        )
    }
}

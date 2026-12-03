package cx.lpm.mobile.feature.actions.button

import cx.lpm.mobile.feature.actions.action
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ActionGroupsTest {
    @Test
    fun `a split group runs its primary child, the remembered one, or the first`() {
        val group = action(
            """{"name":"deploy","primary":"last-used","children":[""" +
                """{"name":"deploy:menu","children":[{"name":"deploy:menu:x"}]},""" +
                """{"name":"deploy:staging"},{"name":"deploy:prod"}]}"""
        )
        assertEquals("deploy:prod", group.primaryChild("prod")?.name)
        assertEquals("deploy:staging", group.primaryChild(null)?.name)
        assertNull(action("""{"name":"g","children":[{"name":"g:a"}]}""").primaryChild(null))
        assertEquals("prod", group.children[2].childKey)
        val ship = action("""{"name":"s","label":"Ship","emoji":"🚀"}""")
        assertEquals("🚀 Ship", ship.displayLabel)
    }
}

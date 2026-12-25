package cx.lpm.mobile.core.navigation

import androidx.navigation3.runtime.NavBackStack
import androidx.navigation3.runtime.NavKey
import cx.lpm.mobile.core.model.SessionKey
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NavigatorTest {
    private val stacks = HomeTab.entries.associateWith { NavBackStack<NavKey>(it.root) }
    private val navigator = Navigator(stacks)

    private val storefront = ProjectKey("storefront")
    private val terminal = TerminalKey("storefront", "t1")
    private val weekly = AutomationKey("blog", "weekly")

    private fun above(tab: HomeTab): List<NavKey> = stacks.getValue(tab).drop(1)

    @Test
    fun `each tab keeps its place and a second tap leads to its root`() {
        navigator.navigate(storefront)
        navigator.select(HomeTab.Automations)
        navigator.navigate(weekly)
        navigator.select(HomeTab.Projects)
        assertEquals(storefront, navigator.current)
        navigator.select(HomeTab.Projects)
        assertEquals(ProjectsKey, navigator.current)
        navigator.select(HomeTab.Automations)
        assertEquals(weekly, navigator.current)
    }

    @Test
    fun `back leaves another tab for the projects as they were left`() {
        navigator.navigate(storefront)
        navigator.select(HomeTab.Automations)
        navigator.navigate(weekly)
        navigator.back()
        assertEquals(HomeTab.Automations.root, navigator.current)
        navigator.back()
        assertEquals(HomeTab.Projects, navigator.tab)
        assertEquals(storefront, navigator.current)
    }

    @Test
    fun `a deep link opens on its tab over its root`() {
        navigator.navigate(storefront)
        navigator.reset(weekly, tab = HomeTab.Automations)
        assertEquals(HomeTab.Automations, navigator.tab)
        assertEquals(listOf(weekly), above(HomeTab.Automations))
        assertEquals(listOf(storefront), above(HomeTab.Projects))
        navigator.reset(UsageKey())
        assertEquals(HomeTab.Projects, navigator.tab)
        assertEquals(listOf(UsageKey()), above(HomeTab.Projects))
        assertEquals(listOf(weekly), above(HomeTab.Automations))
    }

    @Test
    fun `a jump from an open terminal closes it behind another tab`() {
        navigator.reset(storefront, terminal)
        navigator.reset(weekly, tab = HomeTab.Automations)
        assertTrue(above(HomeTab.Projects).isEmpty())
        navigator.select(HomeTab.Todos)
        navigator.navigate(terminal)
        navigator.reset(storefront)
        assertTrue(above(HomeTab.Todos).isEmpty())
        assertEquals(listOf(storefront), above(HomeTab.Projects))
    }

    @Test
    fun `beside two panes the list opens on the projects and a pick starts afresh`() {
        navigator.besideList = true
        navigator.openFromList(storefront)
        navigator.pick(HomeTab.Automations)
        navigator.navigate(weekly)
        navigator.pick(HomeTab.Automations)
        assertTrue(above(HomeTab.Automations).isEmpty())
        navigator.openFromList(UsageKey())
        assertEquals(HomeTab.Projects, navigator.tab)
        assertEquals(listOf(storefront, UsageKey()), above(HomeTab.Projects))
    }

    private val removedHere = mapOf("storefront-2" to "storefront")

    @Test
    fun `a copy removed here gives way to its original and comes back if it stays`() {
        val copy = ProjectKey("storefront-2")
        navigator.besideList = true
        navigator.openFromList(copy)
        navigator.navigate(TerminalKey("storefront-2", "t1"))
        navigator.projectsChanged(listOf("storefront", "storefront-2"), removedHere)
        assertEquals("still listed", 2, above(HomeTab.Projects).size)
        navigator.projectsChanged(listOf("storefront"), removedHere)
        assertEquals(listOf(storefront), above(HomeTab.Projects))
        navigator.projectsChanged(listOf("storefront", "storefront-2"), removedHere)
        assertEquals("it couldn't be removed", listOf(copy), above(HomeTab.Projects))
        navigator.projectsChanged(listOf("blog"), removedHere)
        assertTrue("its original is gone too", above(HomeTab.Projects).isEmpty())
    }

    @Test
    fun `a copy that comes back leaves the reader where they went`() {
        val names = listOf("storefront", "storefront-2")
        fun removed() {
            navigator.openFromList(ProjectKey("storefront-2"))
            navigator.projectsChanged(listOf("storefront"), removedHere)
        }
        navigator.besideList = true

        removed()
        navigator.openFromList(storefront)
        navigator.projectsChanged(names, removedHere)
        assertEquals(listOf(storefront), above(HomeTab.Projects))

        removed()
        navigator.navigate(terminal)
        navigator.projectsChanged(names, removedHere)
        assertEquals(listOf(storefront, terminal), above(HomeTab.Projects))

        removed()
        navigator.select(HomeTab.Todos)
        navigator.projectsChanged(names, removedHere)
        assertEquals(listOf(storefront), above(HomeTab.Projects))
        assertEquals(HomeTab.Todos, navigator.tab)
    }

    @Test
    fun `an ended visit closes its screens whichever tab is up`() {
        val visit = ProjectKey("api", SessionKey.Visit("box"))
        navigator.navigate(visit)
        navigator.navigate(TerminalKey("api", "t2", visit.session))
        navigator.select(HomeTab.Todos)
        navigator.popFrom { it == visit }
        assertTrue(above(HomeTab.Projects).isEmpty())
        assertEquals(HomeTab.Todos, navigator.tab)
    }

    @Test
    fun `a project's own lists are not a tab's root`() {
        assertTrue(AutomationsKey().isTabRoot)
        assertTrue(TodosKey().isTabRoot)
        assertFalse(AutomationsKey(project = "blog").isTabRoot)
        assertFalse(TodosKey(project = "blog").isTabRoot)
    }
}

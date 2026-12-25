package cx.lpm.mobile.feature.memory.composer

import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.keepCollecting
import cx.lpm.mobile.feature.memory.demoSession
import cx.lpm.mobile.feature.memory.memory
import cx.lpm.mobile.feature.memory.settle
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class ComposerMemoryViewModelTest {
    @get:Rule
    val main = MainDispatcherRule()

    @Test
    fun `Claude Code continues a session with the slash command`() = runTest {
        val t = demoSession()
        val vm =
            ComposerMemoryViewModel("storefront", "claude", SessionKey.Live, t.sessions, t.clock)
        assertEquals("/lpm-memory", vm.invocation(""))
        assertEquals("/lpm-memory payments-module ", vm.invocation("payments-module"))
        val codex =
            ComposerMemoryViewModel("storefront", "codex", SessionKey.Live, t.sessions, t.clock)
        assertEquals("\$lpm-memory payments-module ", codex.invocation("payments-module"))
    }

    @Test
    fun `sessions are searched by title, id and text`() = runTest {
        val t = demoSession()
        val vm =
            ComposerMemoryViewModel("storefront", "claude", SessionKey.Live, t.sessions, t.clock)
        keepCollecting(vm.uiState)
        assertTrue(vm.uiState.value.loading)
        vm.load()
        t.settle()
        val state = vm.uiState.value
        assertFalse(state.loading)
        assertEquals(
            listOf(
                "Checkout redesign",
                "Payments module",
                "Cart badge not updating",
                "Product search"
            ),
            state.visible.map {
                it.title
            }
        )
        assertEquals("2 hours ago", state.visible.first().updated)
        assertTrue(state.searchable)
        vm.setQuery("  PAYMENTS-mod ")
        assertEquals(listOf("payments-module"), vm.uiState.value.visible.map { it.name })
        vm.setQuery("cart-badge")
        assertEquals(listOf("cart-badge-bug"), vm.uiState.value.visible.map { it.name })
        vm.setQuery("cold run")
        t.settle()
        assertEquals(listOf("checkout-redesign"), vm.uiState.value.visible.map { it.name })
        assertTrue("cold run" in vm.uiState.value.visible.single().found)
        vm.setQuery("zzz")
        assertTrue(vm.uiState.value.searching)
        t.settle()
        assertFalse(vm.uiState.value.searching)
        assertTrue(vm.uiState.value.visible.isEmpty())

        vm.setQuery("")
        t.memory.delete("storefront", "cart-badge-bug")
        t.settle()
        assertFalse("three fit on the sheet", vm.uiState.value.searchable)
    }

    @Test
    fun `deleting from the picker drops the row`() = runTest {
        val t = demoSession()
        val vm =
            ComposerMemoryViewModel("storefront", "claude", SessionKey.Live, t.sessions, t.clock)
        keepCollecting(vm.uiState)
        vm.load()
        t.settle()
        vm.delete("payments-module")
        t.settle()
        assertEquals(
            listOf("checkout-redesign", "cart-badge-bug", "product-search"),
            vm.uiState.value.sessions.map {
                it.name
            }
        )
    }
}

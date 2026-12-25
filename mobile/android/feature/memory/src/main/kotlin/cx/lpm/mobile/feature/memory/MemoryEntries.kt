package cx.lpm.mobile.feature.memory

import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import cx.lpm.mobile.core.navigation.MemoryKey
import cx.lpm.mobile.core.navigation.MemorySessionKey
import cx.lpm.mobile.core.navigation.Navigator
import cx.lpm.mobile.core.navigation.OwnsBottomEdge
import cx.lpm.mobile.core.navigation.PlainGround
import cx.lpm.mobile.core.navigation.TerminalKey
import cx.lpm.mobile.feature.memory.format.memoryContinuePrompt
import cx.lpm.mobile.feature.memory.list.MemoryRoute
import cx.lpm.mobile.feature.memory.session.MemorySessionRoute

/** A project's session memory and one session's document. */
fun EntryProviderScope<NavKey>.memoryEntries(
    navigator: Navigator,
    slots: MemorySlots = MemorySlots()
) {
    entry<MemoryKey>(metadata = PlainGround.metadata) { key ->
        MemoryRoute(key = key, onNavigate = navigator::navigate, onBack = navigator::back)
    }
    entry<MemorySessionKey>(metadata = OwnsBottomEdge.metadata) { key ->
        MemorySessionRoute(
            key = key,
            onBack = navigator::back,
            continueBar = { state ->
                slots.continueBar(
                    key.session,
                    key.project,
                    !state.deleting,
                    { agent -> memoryContinuePrompt(agent, state.name, state.path) },
                    { navigator.navigate(TerminalKey(key.project, it.id, key.session)) }
                )
            }
        )
    }
}

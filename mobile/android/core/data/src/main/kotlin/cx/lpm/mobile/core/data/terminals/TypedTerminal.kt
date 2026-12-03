package cx.lpm.mobile.core.data.terminals

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.newTerminal
import cx.lpm.mobile.core.model.TerminalInfo

/**
 * The Mac opens a terminal with a command typed at its prompt (`newTerminal` with
 * `typed`), for a shell block's Run in Terminal.
 */
val TerminalsStore.canTypeInNewTerminal: Boolean
    get() = client?.hostFeatures?.contains(LpmClient.TYPED_TERMINAL_FEATURE) == true

/** A new terminal with [command] typed at its prompt, for the user to run. */
fun TerminalsStore.typeInNewTerminal(
    project: String,
    command: String,
    onSpawn: (TerminalInfo) -> Unit
) = spawnTerminal(project, "New tab", onSpawn) { it.newTerminal(project, typed = command) }

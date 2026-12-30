package cx.lpm.mobile.core.data.terminals

import cx.lpm.mobile.core.model.KeyChord

/** Whether Control Return has the terminal's agent take what waits at once. */
fun TerminalsState.sendsNow(id: String): Boolean =
    tab(id)?.let { it.cli == "claude" && it.agentRunning } == true

/** A key from the key bar; with ctrl held for the terminal it goes with Control, and ctrl lets go. */
fun TerminalsStore.typeKey(id: String, sequence: String) {
    if (state.value.ctrlHeld != id) return input(id, sequence)
    setCtrlHeld(null)
    input(id, KeyChord.control(sequence, state.value.sendsNow(id)))
}

/**
 * What was typed into the terminal itself. Held ctrl takes only a key, so a report the
 * terminal sends on its own passes it by.
 */
fun TerminalsStore.typeText(id: String, text: String) {
    if (KeyChord.takesControl(text)) typeKey(id, text) else input(id, text)
}

fun TerminalsStore.toggleCtrl(id: String) {
    setCtrlHeld(if (state.value.ctrlHeld == id) null else id)
}

/** A command key types its own text, so ctrl held for [id] has nothing to go with. */
fun TerminalsStore.releaseCtrl(id: String) {
    if (state.value.ctrlHeld == id) setCtrlHeld(null)
}

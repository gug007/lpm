package cx.lpm.mobile.core.data.terminals

import cx.lpm.mobile.core.model.KeyChord

/** A key from the key bar; with ctrl held for the terminal it goes with Control, and ctrl lets go. */
fun TerminalsStore.typeKey(id: String, sequence: String) {
    if (state.value.ctrlHeld != id) return input(id, sequence)
    setCtrlHeld(null)
    input(id, KeyChord.control(sequence))
}

/**
 * What was typed into the terminal itself. Held ctrl takes only a key, so a report the
 * terminal sends on its own passes it by.
 */
fun TerminalsStore.typeText(id: String, text: String) {
    if (state.value.ctrlHeld != id || !KeyChord.takesControl(text)) return input(id, text)
    setCtrlHeld(null)
    input(id, KeyChord.control(text))
}

fun TerminalsStore.toggleCtrl(id: String) {
    setCtrlHeld(if (state.value.ctrlHeld == id) null else id)
}

/** A command key types its own text, so ctrl held for [id] has nothing to go with. */
fun TerminalsStore.releaseCtrl(id: String) {
    if (state.value.ctrlHeld == id) setCtrlHeld(null)
}

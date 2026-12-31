package cx.lpm.mobile.feature.automations.format

import cx.lpm.mobile.core.model.AutomationHistoryEntry
import cx.lpm.mobile.core.model.fencedBlock

/** "exit 1", or nothing for a check that never ended by itself. */
fun automationCheckExit(entry: AutomationHistoryEntry): String =
    entry.verifyExitCode?.let { "exit $it" }.orEmpty()

/** The failed check, told to the agent whose run it was, in the desktop's words. */
fun automationCheckPrompt(entry: AutomationHistoryEntry): String {
    val exit = automationCheckExit(entry)
    val command = entry.verifyCommand.trim()
    val said = entry.verifyOutput.trim()
    return listOfNotNull(
        "The check that runs after you finish failed${if (exit.isEmpty()) "" else " ($exit)"}.",
        if (command.isEmpty()) null else fencedBlock("It ran", command),
        if (said.isEmpty()) "It printed nothing." else fencedBlock("It said", said),
        if (command.isEmpty()) {
            "Fix what it found, then check your work again."
        } else {
            "Fix what it found, then run it again to make sure it passes."
        }
    ).joinToString("\n\n")
}

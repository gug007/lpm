package cx.lpm.mobile.feature.terminal.composer

import cx.lpm.mobile.core.model.DuplicateRun

/** "Run in duplicates" as it was asked for: the prompt's [tab] then, and what it [run]s. */
class FirstCopy internal constructor(internal val tab: ComposerTab, val run: DuplicateRun) {
    internal constructor(tab: ComposerTab, copies: Int, action: String, agent: String) : this(
        tab,
        DuplicateRun(
            prompt = tab.text,
            copies = copies,
            files = tab.attachments.mapNotNull { it.macPath },
            action = action,
            agent = agent
        )
    )
}

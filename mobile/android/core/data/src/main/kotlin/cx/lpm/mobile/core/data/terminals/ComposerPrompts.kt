package cx.lpm.mobile.core.data.terminals

import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore

/**
 * The terminals' composers as other features reach them, such as a file preview's
 * Mention putting `@path` in the prompt of the tab it was opened from.
 */
interface ComposerPrompts : SessionStore {
    /** Add [text] at the end of the prompt typed for terminal [termId], if it has one. */
    fun append(termId: String, text: String)

    /**
     * Puts a message that couldn't go into terminal [termId] in its prompt box, saying why:
     * its agent [asks] something, which would have taken it as the answer.
     */
    fun keep(termId: String, project: String, text: String, asks: Boolean)
}

/** The session's composers; null where no feature provides them (a test's session). */
fun MacSession.composerPrompts(): ComposerPrompts? =
    stores.filterIsInstance<ComposerPrompts>().firstOrNull()

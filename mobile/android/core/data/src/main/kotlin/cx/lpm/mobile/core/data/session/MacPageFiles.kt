package cx.lpm.mobile.core.data.session

import java.io.InputStream

/**
 * The files beside an action's page on the Mac (`fileChunk` with `page`), which the
 * page loads by relative URL as it does on the desktop. The files feature's fetches
 * do the reading.
 */
interface MacPageFiles : SessionStore {
    /** [path] in the folder the Mac lent as [page], opened; null when it can't send it. */
    suspend fun openBesidePage(project: String, page: String, path: String): InputStream?
}

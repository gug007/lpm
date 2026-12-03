package cx.lpm.mobile.core.data.session

/**
 * A file on the Mac read whole (`fileChunk`), for a picture a conversation's answer
 * names. The files feature's fetches do the reading; null when the file isn't there
 * or couldn't be read.
 */
interface MacFileBytes : SessionStore {
    suspend fun read(project: String, path: String): ByteArray?
}

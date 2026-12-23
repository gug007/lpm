package cx.lpm.mobile.core.data.git

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.requestFileParts
import cx.lpm.mobile.core.data.session.MacAnswer
import cx.lpm.mobile.core.data.session.MacRequestError
import cx.lpm.mobile.core.data.session.MacRequests
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.model.CommitCarry
import cx.lpm.mobile.core.model.CommitFileChanges
import cx.lpm.mobile.core.model.CommitPick
import cx.lpm.mobile.core.protocol.FilePartsReply

/**
 * A commit as it was asked for: held while the look for secrets runs, and kept while
 * a hook's panel offers it again.
 */
data class PendingCommit(
    val message: String,
    /** The files that go in whole; [picks] are those with only some of their changes. */
    val files: List<String>,
    val push: Boolean,
    val picks: List<CommitPick> = emptyList()
) {
    val paths: List<String> get() = files + picks.map { it.path }

    /**
     * The commit with [path] read again; null when a tick has no change to go to, as it
     * would then commit less than was asked.
     */
    fun carried(path: String, file: CommitFileChanges?, by: CommitCarry): PendingCommit? {
        val pick = picks.firstOrNull { it.path == path } ?: return this
        val next = file?.let { pick.carried(it, by) }?.takeUnless { it.lost } ?: return null
        return copy(picks = picks.map { if (it.path == path) next.pick else it })
    }
}

/** A file's changes as the Mac read them, or the sentence saying why it couldn't. */
sealed interface FileChangesRead {
    /** No [file] when it only goes in whole. */
    data class Done(val file: CommitFileChanges?) : FileChangesRead

    data class Failed(val error: String) : FileChangesRead
}

/** A changed file's separate changes, to commit only some. [GitExtrasStore]'s part. */
internal class GitCommitParts(private val session: MacSession) {
    private val reads = MacRequests<FilePartsReply>(READ_TIMEOUT_MS)

    val available: Boolean
        get() = LpmClient.GIT_COMMIT_PARTS_FEATURE in session.client?.hostFeatures.orEmpty()

    suspend fun read(project: String, path: String): FileChangesRead {
        val client = session.client
            ?: return FileChangesRead.Failed(MacRequestError.Disconnected.message)
        return when (val answer = reads.ask { client.requestFileParts(project, path, it) }) {
            is MacAnswer.Reply -> answer.value.error?.let(FileChangesRead::Failed)
                ?: FileChangesRead.Done(answer.value.file)

            is MacAnswer.None -> FileChangesRead.Failed(answer.why.message)
        }
    }

    fun apply(reply: FilePartsReply) = reads.deliver(reply.reqId, reply)

    fun failReads() = reads.failAll()

    private companion object {
        const val READ_TIMEOUT_MS = 30_000L
    }
}

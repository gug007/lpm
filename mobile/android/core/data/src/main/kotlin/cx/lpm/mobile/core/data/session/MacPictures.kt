package cx.lpm.mobile.core.data.session

import cx.lpm.mobile.core.model.ChangedPicture

/** A changed picture's versions, read off the Mac (`fileChunk` with `git`) by the files feature. */
interface MacPictures : SessionStore {
    /** False for a Mac too old to send them. */
    val sendsPictures: Boolean

    /** Cancelling stops the reading. */
    suspend fun version(picture: ChangedPicture, side: ChangedPicture.Side): MacPicture
}

sealed interface MacPicture {
    /** [stamp] is the same for the same picture. */
    class Read(val bytes: ByteArray, val stamp: Long) : MacPicture

    data object Absent : MacPicture

    data class Failed(val message: String) : MacPicture
}

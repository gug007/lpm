package cx.lpm.mobile.core.ui.picture

import androidx.compose.runtime.Stable
import androidx.compose.ui.geometry.Size
import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.prefs.PreferenceKeys
import cx.lpm.mobile.core.data.session.MacPicture
import cx.lpm.mobile.core.data.session.MacPictures
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.model.ChangedPicture
import cx.lpm.mobile.core.model.PictureReview
import cx.lpm.mobile.core.ui.decodeImage
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.withContext

/** The changed pictures of a project's reviews, read off its Mac as their rows show. */
@Stable
class ChangedPictures(
    private val prefs: AppPreferences,
    private val project: String,
    private val session: () -> MacSession?
) {
    private val mac: MacPictures?
        get() = session()?.stores?.filterIsInstance<MacPictures>()?.firstOrNull()

    val compare: PictureCompare
        get() = PictureCompare.of(prefs.string(PreferenceKeys.GIT_REVIEW_PICTURES))
    val compares: Flow<PictureCompare> = prefs.data.map { compare }.distinctUntilChanged()

    fun setCompare(way: PictureCompare) =
        prefs.setString(PreferenceKeys.GIT_REVIEW_PICTURES, way.key)

    /** null for a file that isn't a picture, or from a Mac too old to send it. */
    fun of(
        path: String,
        status: String,
        oldPath: String?,
        review: PictureReview,
        stamp: String = ""
    ): ChangedPicture? = if (ChangedPicture.names(path) && mac?.sendsPictures == true) {
        ChangedPicture(project, path, status, oldPath, review, stamp)
    } else {
        null
    }

    suspend fun load(picture: ChangedPicture, side: ChangedPicture.Side): PictureVersion {
        val mac = mac ?: return PictureVersion.Absent
        return when (val read = mac.version(picture, side)) {
            MacPicture.Absent -> PictureVersion.Absent

            is MacPicture.Failed -> PictureVersion.Failed(read.message)

            is MacPicture.Read -> withContext(Dispatchers.Default) {
                decodeImage(read.bytes, LONG_SIDE)?.let {
                    PictureVersion.Shown(
                        image = it.bitmap,
                        pixels = Size(it.width.toFloat(), it.height.toFloat()),
                        bytes = read.bytes.size.toLong(),
                        stamp = read.stamp
                    )
                } ?: PictureVersion.Failed(null)
            }
        }
    }

    private companion object {
        /** Pixels on the long side: a full-width row at 3×. */
        const val LONG_SIDE = 1400
    }
}

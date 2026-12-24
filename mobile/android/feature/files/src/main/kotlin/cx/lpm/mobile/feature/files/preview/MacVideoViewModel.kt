package cx.lpm.mobile.feature.files.preview

import androidx.lifecycle.ViewModel
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.feature.files.fetch.FileFetch
import cx.lpm.mobile.feature.files.fetch.FileFetches
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

/** The video a [MacVideo] shows, copied over from the Mac and kept while the screen turns. */
@HiltViewModel(assistedFactory = MacVideoViewModel.Factory::class)
class MacVideoViewModel @AssistedInject constructor(@Assisted video: Video, sessions: MacSessions) :
    ViewModel() {
    @AssistedFactory
    interface Factory {
        fun create(video: Video): MacVideoViewModel
    }

    data class Video(val session: SessionKey, val project: String, val path: String)

    private val fetch: FileFetch? =
        sessions[video.session]?.store<FileFetches>()?.fetch(video.project, listOf(video.path))
    private var isOpen = false

    val state: StateFlow<FileFetch.State> = fetch?.state ?: MutableStateFlow(
        FileFetch.State(video.path, FileFetch.Phase.Failed(FileFetch.GONE))
    )

    fun open() {
        if (!isOpen) retry()
    }

    fun retry() {
        isOpen = true
        fetch?.retry()
    }

    fun close() {
        isOpen = false
        fetch?.close()
    }

    override fun onCleared() = close()
}

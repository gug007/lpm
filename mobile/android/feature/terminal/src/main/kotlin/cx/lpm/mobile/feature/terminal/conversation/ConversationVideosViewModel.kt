package cx.lpm.mobile.feature.terminal.conversation

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.conversation.ConversationStore
import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.prefs.PreferenceKeys
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.AnswerVideo
import cx.lpm.mobile.core.model.AnswerVideoDepth
import cx.lpm.mobile.core.model.VideoQuality
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.launch

/** Has a conversation's Mac make videos of its answers, and take them away. */
@HiltViewModel(assistedFactory = ConversationVideosViewModel.Factory::class)
class ConversationVideosViewModel @AssistedInject constructor(
    @Assisted private val target: ConversationTarget,
    sessions: MacSessions,
    private val prefs: AppPreferences
) : ViewModel() {
    @AssistedFactory
    interface Factory {
        fun create(target: ConversationTarget): ConversationVideosViewModel
    }

    private val session = sessions[target.session]
    private val conversations = session?.store<ConversationStore>()

    /** How far the last one picked went. */
    var depth: AnswerVideoDepth
        get() = AnswerVideoDepth.of(prefs.string(PreferenceKeys.CONVERSATION_VIDEO_DEPTH))
        set(picked) = prefs.setString(PreferenceKeys.CONVERSATION_VIDEO_DEPTH, picked.id)

    /** What the Mac starts a new video with; null where it can't be asked for one. */
    val quality: VideoQuality? get() = session?.store<ProjectsStore>()?.state?.value?.videoQuality

    fun start(item: String, depth: AnswerVideoDepth, quality: VideoQuality?) =
        change { makeVideo(target.terminal, target.project, item, depth, quality) }

    fun remake(video: AnswerVideo, quality: VideoQuality) =
        change { remakeVideo(target.terminal, target.project, video.id, quality) }

    fun remove(video: AnswerVideo) = change { removeVideo(target.terminal, video.id) }

    fun refuse(why: String) {
        session?.alerts?.showError(why)
    }

    private fun change(run: suspend ConversationStore.() -> String?) {
        val conversations = conversations ?: return
        viewModelScope.launch { conversations.run()?.let(::refuse) }
    }
}

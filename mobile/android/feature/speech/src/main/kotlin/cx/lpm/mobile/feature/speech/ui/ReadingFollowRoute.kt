package cx.lpm.mobile.feature.speech.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.structuralEqualityPolicy
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.component.ReadingFollow

/**
 * The message read aloud as a conversation follows it: which it is, whether the reader
 * left it (for the room "Back to reading" takes), when to bring it back into view, and
 * the drag that leaves it.
 */
@Composable
fun rememberReadingFollow(viewModel: SpeechViewModel = hiltViewModel()): ReadingFollow {
    val state = viewModel.uiState.collectAsStateWithLifecycle()
    val follow by remember(state) {
        derivedStateOf(structuralEqualityPolicy()) {
            val now = state.value
            Followed(
                source = now.sourceId.takeIf { now.isActive },
                away = now.isActive && !now.following,
                request = now.followToken
            )
        }
    }
    return remember(viewModel, follow) {
        ReadingFollow(follow.source, follow.away, follow.request, viewModel::stopFollowing)
    }
}

private data class Followed(val source: String?, val away: Boolean, val request: Int?)

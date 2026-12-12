package cx.lpm.mobile.feature.todos

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.ui.media.ConversationMediaActions

/** The to-dos' images (iOS `TodoSheet`): fetched as they show, and a tap opening one. */
@Composable
internal fun rememberTodoMedia(
    viewModel: TodosViewModel,
    onOpenFile: (path: String) -> Unit
): ConversationMediaActions {
    val pictures = viewModel.pictures.pictures.collectAsStateWithLifecycle()
    val haptics = LocalHapticFeedback.current
    val openFile by rememberUpdatedState(onOpenFile)
    return remember(viewModel, haptics) {
        ConversationMediaActions(
            picture = { pictures.value[it] },
            onLoadPicture = viewModel.pictures::load,
            onOpenPath = { path ->
                haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                openFile(path)
            }
        )
    }
}

/** The same, closing the to-do's sheet first: the file opens as a screen of its own, under it. */
internal fun ConversationMediaActions.closing(close: () -> Unit) = ConversationMediaActions(
    picture = picture,
    onLoadPicture = onLoadPicture,
    onOpenPath = { path ->
        close()
        onOpenPath(path)
    }
)

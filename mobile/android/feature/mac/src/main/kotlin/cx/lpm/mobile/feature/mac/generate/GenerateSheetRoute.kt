package cx.lpm.mobile.feature.mac.generate

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.sheetKey
import cx.lpm.mobile.core.ui.media.ConversationMediaActions

/**
 * The session's oldest waiting `lpm generate` requests over whatever is open (iOS
 * `GenerateSheets`): one, or everything one agent waits for in one project. Swiping them
 * away leaves them waiting on the Mac.
 */
@Composable
fun GenerateSheetRoute(session: SessionKey = SessionKey.Live) {
    val viewModel = generateViewModel(session)
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val batch = state.generate.batch
    val first = batch.requests.firstOrNull() ?: return
    val pictures = viewModel.pictures.pictures.collectAsStateWithLifecycle()
    val actions = remember(viewModel) {
        ConversationMediaActions(
            picture = { pictures.value[it] },
            onLoadPicture = viewModel.pictures::load
        )
    }
    val projectLabel = state.projectLabel.ifEmpty { first.project }
    key(batch.sheetKey) {
        ModalSheet(
            onDismissRequest = { viewModel.setAside(batch.requests) },
            state = rememberModalSheetState(medium = true),
            fullHeight = false,
            plain = true
        ) {
            if (batch.requests.size > 1) {
                GenerateBatchContent(
                    batch = batch,
                    projectLabel = projectLabel,
                    macName = state.macLabel,
                    waiting = state.generate.waiting,
                    busy = state.generate.answering != null,
                    error = state.generate.error,
                    actions = actions,
                    onAnswer = viewModel::answer
                )
            } else {
                key(first.id) {
                    GenerateRequestContent(
                        request = first,
                        projectLabel = projectLabel,
                        macName = state.macLabel,
                        waiting = state.generate.waiting,
                        busy = state.generate.answering == first.id,
                        error = state.generate.error,
                        actions = actions,
                        onAnswer = { viewModel.answer(listOf(it)) }
                    )
                }
            }
        }
    }
}

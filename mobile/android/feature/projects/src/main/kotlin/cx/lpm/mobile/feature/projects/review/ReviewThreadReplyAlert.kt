package cx.lpm.mobile.feature.projects.review

import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardCapitalization
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.AlertTextField
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.core.model.ReviewThread
import cx.lpm.mobile.feature.projects.R

/**
 * Asks for the reply to an open review comment (iOS `reviewThreadReply`); [draft] is a
 * reply that didn't go through, back in the field.
 */
@Composable
internal fun ReviewThreadReplyAlert(
    thread: ReviewThread,
    draft: String,
    onSend: (String) -> Unit,
    onDismiss: () -> Unit
) {
    var text by remember(thread.id) { mutableStateOf(draft) }
    val reply = stringResource(R.string.review_thread_reply)
    LpmAlert(
        title = stringResource(R.string.review_thread_reply_to, thread.comments.first().author),
        textField = {
            AlertTextField(
                text,
                { text = it },
                reply,
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences)
            )
        },
        buttons = listOf(
            AlertButton(stringResource(R.string.cancel), AlertRole.Cancel),
            AlertButton(reply, enabled = text.isNotBlank()) { onSend(text) }
        ),
        onDismissRequest = onDismiss
    )
}

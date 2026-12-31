package cx.lpm.mobile.feature.mac.generate

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.PlainIconButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.GenerateRequest
import cx.lpm.mobile.core.ui.media.ConversationMediaActions
import cx.lpm.mobile.feature.mac.R

/**
 * One of the requests on a shared sheet: its prompt and file, with its own Edit and a way
 * to leave it out (iOS `GenerateBatchRow`).
 */
@Composable
internal fun GenerateBatchRow(
    request: GenerateRequest,
    facts: List<String>,
    prompt: String,
    editing: Boolean,
    busy: Boolean,
    actions: ConversationMediaActions,
    onPrompt: (String) -> Unit,
    onEditing: (Boolean) -> Unit,
    onLeaveOut: () -> Unit
) {
    val type = LpmTheme.typography
    val editLabel = stringResource(R.string.generate_edit_prompt, request.out)
    Row(
        Modifier
            .fillMaxWidth()
            .padding(start = 14.dp, top = 12.dp, end = 8.dp, bottom = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        request.source?.let { GenerateSourceThumb(it, actions, side = 40.dp) }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            GeneratePrompt(
                prompt = prompt,
                editing = editing,
                speech = request.isSpeech,
                style = type.subheadline,
                maxLines = 3,
                onChange = onPrompt
            )
            Text(
                (listOf(request.out) + facts).joinToString(" · "),
                style = type.caption1.copy(fontFamily = FontFamily.Monospace),
                color = LpmTheme.colors.secondaryLabel,
                maxLines = 1,
                overflow = TextOverflow.MiddleEllipsis
            )
            request.source?.let { GenerateSourceLine(it) }
            LinkButton(
                text = stringResource(
                    if (editing) R.string.generate_done else R.string.generate_edit
                ),
                onClick = { onEditing(!editing) },
                textStyle = type.footnote,
                modifier = if (editing) {
                    Modifier
                } else {
                    Modifier.semantics { contentDescription = editLabel }
                }
            )
        }
        PlainIconButton(
            icon = painterResource(DesignR.drawable.ic_close),
            contentDescription = stringResource(R.string.generate_leave_out, request.out),
            onClick = { if (!busy) onLeaveOut() },
            tint = LpmTheme.colors.secondaryLabel
        )
    }
}

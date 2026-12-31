package cx.lpm.mobile.feature.mac.generate

import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.GenerateSource
import cx.lpm.mobile.core.model.MediaFile
import cx.lpm.mobile.core.ui.media.ConversationMediaActions
import cx.lpm.mobile.core.ui.media.ConversationMediaPicture
import cx.lpm.mobile.core.ui.media.ConversationMediaPictureView
import cx.lpm.mobile.feature.mac.R

/**
 * The image a request changes, small; a tap opens it large. Nothing is shown for one that
 * can't be read: its name is in the line beside it.
 */
@Composable
internal fun GenerateSourceThumb(
    source: GenerateSource,
    actions: ConversationMediaActions,
    side: Dp = 64.dp
) {
    val file = MediaFile(source.path)
    val picture = actions.picture(file)
    if (picture == ConversationMediaPicture.Failed) return
    var open by remember { mutableStateOf(false) }
    val label = stringResource(R.string.generate_open_source, source.shown)
    ConversationMediaPictureView(
        file = file,
        actions = actions,
        small = true,
        modifier = Modifier
            .size(side)
            .clip(RoundedCornerShape(8.dp))
            .clickableNoIndication({ open = true })
            .clearAndSetSemantics { contentDescription = label }
    )
    if (open && picture is ConversationMediaPicture.Loaded) {
        GenerateSourceViewer(source.shown, picture.image.bitmap, onDismiss = { open = false })
    }
}

/** Which image a request changes, and what becomes of it. */
@Composable
internal fun GenerateSourceLine(source: GenerateSource) {
    Text(
        source.line,
        style = LpmTheme.typography.footnote,
        color = if (source.replaced) LpmTheme.colors.orange else LpmTheme.colors.secondaryLabel
    )
}

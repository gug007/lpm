package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.GlassCapsuleButton
import cx.lpm.mobile.core.designsystem.component.GlassIconButton
import cx.lpm.mobile.core.designsystem.component.LpmTopBar
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.ui.rememberZoomState
import cx.lpm.mobile.core.ui.zoomable
import cx.lpm.mobile.feature.terminal.R

/** One attached image at full size on black, to pinch closer and share. */
@Composable
internal fun ConversationImageViewer(
    bytes: ByteArray,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier
) {
    val sheet = rememberModalSheetState()
    val image = rememberFullImage(bytes)
    val zoom = rememberZoomState()
    val context = LocalContext.current
    ModalSheet(
        onDismissRequest = onDismiss,
        modifier = modifier,
        state = sheet,
        contentInsets = WindowInsets(0)
    ) {
        Box(
            Modifier
                .fillMaxSize()
                .background(Color.Black)
                .clipToBounds()
        ) {
            if (image != null) {
                Image(
                    bitmap = image.bitmap,
                    contentDescription = null,
                    contentScale = ContentScale.Fit,
                    modifier = Modifier
                        .fillMaxSize()
                        .zoomable(zoom, panWithOneFinger = true)
                )
            } else {
                ActivityIndicator(Modifier.align(Alignment.Center))
            }
            LpmTopBar(
                title = "",
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 16.dp),
                windowInsets = WindowInsets(0),
                leading = {
                    if (image != null) {
                        GlassIconButton(
                            icon = painterResource(DesignR.drawable.ic_ios_share),
                            contentDescription = stringResource(R.string.conversation_share),
                            onClick = { context.shareConversationImage(bytes, image.mimeType) }
                        )
                    }
                },
                trailing = {
                    GlassCapsuleButton(
                        text = stringResource(R.string.conversation_done),
                        onClick = { sheet.dismiss(onDismiss) },
                        textStyle = LpmTheme.typography.headline
                    )
                }
            )
        }
    }
}

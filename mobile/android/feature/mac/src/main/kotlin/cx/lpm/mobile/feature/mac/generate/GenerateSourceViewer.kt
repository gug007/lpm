package cx.lpm.mobile.feature.mac.generate

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.GlassCapsuleButton
import cx.lpm.mobile.core.designsystem.component.LpmTopBar
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.ui.rememberZoomState
import cx.lpm.mobile.core.ui.zoomable
import cx.lpm.mobile.feature.mac.R

/** The image a request changes, whole on black, over the request. */
@Composable
internal fun GenerateSourceViewer(name: String, image: ImageBitmap, onDismiss: () -> Unit) {
    val sheet = rememberModalSheetState()
    ModalSheet(onDismissRequest = onDismiss, state = sheet, contentInsets = WindowInsets(0)) {
        Box(
            Modifier
                .fillMaxSize()
                .background(Color.Black)
                .clipToBounds()
        ) {
            Image(
                bitmap = image,
                contentDescription = name,
                contentScale = ContentScale.Fit,
                modifier = Modifier
                    .fillMaxSize()
                    .zoomable(rememberZoomState(), panWithOneFinger = true)
            )
            LpmTheme(darkTheme = true) {
                LpmTopBar(
                    title = name.substringAfterLast('/'),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 16.dp),
                    windowInsets = WindowInsets(0),
                    trailing = {
                        GlassCapsuleButton(
                            text = stringResource(R.string.generate_done),
                            onClick = { sheet.dismiss(onDismiss) },
                            textStyle = LpmTheme.typography.headline
                        )
                    }
                )
            }
        }
    }
}

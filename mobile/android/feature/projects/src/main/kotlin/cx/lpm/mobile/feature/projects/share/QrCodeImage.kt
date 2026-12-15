package cx.lpm.mobile.feature.projects.share

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.WriterException
import com.google.zxing.common.BitMatrix
import com.google.zxing.qrcode.QRCodeWriter
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel

/**
 * [text] as a QR code, drawn sharp at any size (iOS `QRCodeImage`). It's only ever read
 * off a screen, so it takes the least error correction and stays the least dense.
 */
@Composable
internal fun QrCodeImage(text: String, modifier: Modifier = Modifier) {
    val matrix = remember(text) { encode(text) } ?: return
    Canvas(
        modifier
            .background(Color.White, RoundedCornerShape(12.dp))
            .padding(10.dp)
    ) {
        val cell = minOf(size.width / matrix.width, size.height / matrix.height)
        for (y in 0 until matrix.height) {
            for (x in 0 until matrix.width) {
                if (matrix[x, y]) {
                    drawRect(
                        Color.Black,
                        Offset(x * cell, y * cell),
                        Size(cell + 0.5f, cell + 0.5f)
                    )
                }
            }
        }
    }
}

private fun encode(text: String): BitMatrix? = try {
    QRCodeWriter().encode(
        text,
        BarcodeFormat.QR_CODE,
        0,
        0,
        mapOf(
            EncodeHintType.ERROR_CORRECTION to ErrorCorrectionLevel.L,
            EncodeHintType.MARGIN to 0,
            EncodeHintType.CHARACTER_SET to "UTF-8"
        )
    )
} catch (e: WriterException) {
    null
}

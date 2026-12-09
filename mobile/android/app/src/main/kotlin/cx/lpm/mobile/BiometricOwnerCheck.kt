package cx.lpm.mobile

import android.os.Build
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_STRONG
import androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_WEAK
import androidx.biometric.BiometricManager.Authenticators.DEVICE_CREDENTIAL
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import cx.lpm.mobile.core.data.lock.OwnerCheck
import kotlin.coroutines.resume
import kotlinx.coroutines.suspendCancellableCoroutine

/** The phone's fingerprint, face or screen lock, through the system prompt (iOS `LAContext`). */
internal class BiometricOwnerCheck(private val activity: FragmentActivity) : OwnerCheck {
    override fun available(strong: Boolean): Boolean =
        BiometricManager.from(activity).canAuthenticate(authenticators(strong)) ==
            BiometricManager.BIOMETRIC_SUCCESS

    override suspend fun check(reason: String, strong: Boolean): Boolean =
        suspendCancellableCoroutine { done ->
            val prompt = BiometricPrompt(
                activity,
                ContextCompat.getMainExecutor(activity),
                object : BiometricPrompt.AuthenticationCallback() {
                    override fun onAuthenticationSucceeded(
                        result: BiometricPrompt.AuthenticationResult
                    ) {
                        if (done.isActive) done.resume(true)
                    }

                    override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                        if (done.isActive) done.resume(false)
                    }
                }
            )
            prompt.authenticate(
                BiometricPrompt.PromptInfo.Builder()
                    .setTitle(reason)
                    .setAllowedAuthenticators(authenticators(strong))
                    .build()
            )
            done.invokeOnCancellation { prompt.cancelAuthentication() }
        }

    private companion object {
        /**
         * Android 9 and 10 can't pair a strong biometric with the screen lock, so there
         * [strong] settles for any biometric or the screen lock.
         */
        fun authenticators(strong: Boolean): Int =
            if (strong && Build.VERSION.SDK_INT !in Build.VERSION_CODES.P..Build.VERSION_CODES.Q) {
                BIOMETRIC_STRONG or DEVICE_CREDENTIAL
            } else {
                BIOMETRIC_WEAK or DEVICE_CREDENTIAL
            }
    }
}

package cx.lpm.mobile.core.model

/** A step on the way from an agent's `lpm signin` to signed in (iOS `SignInTrack`). */
enum class SignInStep { Asked, LpmTypes, YouSignIn, Code, Approve, SignedIn }

/** The steps of a sign-in and the one it's on. */
data class SignInTrack(val steps: List<SignInStep>, val at: Int)

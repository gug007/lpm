import XCTest
@testable import LpmMobile

final class EnvSecretTests: XCTestCase {
    func testAReferenceIsToldFromAValue() {
        XCTAssertEqual(EnvSecret("op://Dev/Stripe/secret key")?.place, "Dev › Stripe › secret key")
        XCTAssertEqual(EnvSecret(" op://Dev/Login/one-time password?attribute=otp ")?.place,
                       "Dev › Login › one-time password")
        XCTAssertEqual(EnvSecret("keychain://shop/KEY")?.store, .keychain)
        for plain in ["", "3000", "https://op.example", "see op://x/y/z"] {
            XCTAssertNil(EnvSecret(plain), plain)
        }
        XCTAssertEqual(EnvSecret.keychainReference(project: "shop", key: " KEY "), "keychain://shop/KEY")
    }

    func testTypingIsToldFromAPaste() {
        XCTAssertTrue(EnvSecret.isTyped("op://", over: "op:/"))
        XCTAssertTrue(EnvSecret.isTyped("op:/", over: "op://"))
        XCTAssertFalse(EnvSecret.isTyped("op://Dev/Stripe/key", over: ""))
    }

    func testTheAnswersAreRead() {
        let look = EnvSecretReply(["reqId": "1", "ok": true, "stores": ["keychain": "linux", "onePassword": false],
                                   "states": ["keychain://a": ["state": "found", "message": ""]]])
        XCTAssertNil(look.error)
        XCTAssertEqual(look.stores.keychainLabel, "Kept on the Computer")
        XCTAssertFalse(look.stores.onePassword)
        XCTAssertEqual(look.states["keychain://a"]?.isFound, true)

        let fields = EnvSecretReply(["reqId": "2", "ok": true, "fields": [
            ["label": "secret key", "section": "Live", "reference": "op://Dev/Stripe/Live/secret key", "secret": true],
            ["label": "no reference"],
        ]])
        XCTAssertEqual(fields.fields.map(\.reference), ["op://Dev/Stripe/Live/secret key"])
        XCTAssertEqual(EnvSecretReply(["reqId": "3", "ok": false, "error": "Unlock 1Password and try again."]).error,
                       "Unlock 1Password and try again.")
    }
}

import Foundation
import Capacitor
import StoreKit

@objc(StorefrontCountryPlugin)
public class StorefrontCountryPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "StorefrontCountryPlugin"
    public let jsName = "StorefrontCountry"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getCountryCode", returnType: CAPPluginReturnPromise)
    ]

    @objc func getCountryCode(_ call: CAPPluginCall) {
        if #available(iOS 15.0, *) {
            Task { @MainActor in
                let code = await Storefront.current?.countryCode
                if let code, !code.isEmpty {
                    call.resolve(["countryCode": code])
                    return
                }
                self.resolveFromPaymentQueue(call)
            }
            return
        }
        resolveFromPaymentQueue(call)
    }

    private func resolveFromPaymentQueue(_ call: CAPPluginCall) {
        if let code = SKPaymentQueue.default().storefront?.countryCode, !code.isEmpty {
            call.resolve(["countryCode": code])
            return
        }
        call.resolve(["countryCode": NSNull()])
    }
}
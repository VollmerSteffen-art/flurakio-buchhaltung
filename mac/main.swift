// main.swift – Mac window of Flurakio Buchhaltung (free version, MIT licensed).
//
// What it does:
//   1. picks a free local port
//   2. starts the bundled Python (Contents/Resources/python/<arch>/bin/python3) with App/server.py
//   3. shows the page http://127.0.0.1:<port>/ in a WebKit window
// Nothing leaves the Mac: the server only listens on 127.0.0.1. No PIN, no account.
// Build: ./scripts/build_app.sh

import AppKit
import WebKit

let TITLE = "Flurakio Buchhaltung"

/// Asks macOS for a free TCP port on 127.0.0.1.
func freePort() -> Int {
    let s = socket(AF_INET, SOCK_STREAM, 0)
    defer { close(s) }
    var a = sockaddr_in()
    a.sin_family = sa_family_t(AF_INET)
    a.sin_port = 0
    a.sin_addr.s_addr = inet_addr("127.0.0.1")
    var len = socklen_t(MemoryLayout<sockaddr_in>.size)
    _ = withUnsafePointer(to: &a) { $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { bind(s, $0, len) } }
    _ = withUnsafeMutablePointer(to: &a) { $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { getsockname(s, $0, &len) } }
    return Int(UInt16(bigEndian: a.sin_port))
}

/// True when something answers on 127.0.0.1:port (the Python server is ready).
func portIsOpen(_ port: Int) -> Bool {
    let s = socket(AF_INET, SOCK_STREAM, 0)
    defer { close(s) }
    var a = sockaddr_in()
    a.sin_family = sa_family_t(AF_INET)
    a.sin_port = in_port_t(UInt16(port).bigEndian)
    a.sin_addr.s_addr = inet_addr("127.0.0.1")
    return withUnsafePointer(to: &a) {
        $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { connect(s, $0, socklen_t(MemoryLayout<sockaddr_in>.size)) == 0 }
    }
}

/// The bundled Python for this Mac's processor (Apple Silicon or Intel).
func bundledPython() -> URL? {
    #if arch(arm64)
    let arch = "arm64"
    #else
    let arch = "x86_64"
    #endif
    let url = Bundle.main.resourceURL!.appendingPathComponent("python/\(arch)/bin/python3")
    return FileManager.default.isExecutableFile(atPath: url.path) ? url : nil
}

final class AppController: NSObject, NSApplicationDelegate, WKUIDelegate, WKNavigationDelegate, WKDownloadDelegate {
    let port = freePort()
    var address: URL { URL(string: "http://127.0.0.1:\(port)/")! }
    var window: NSWindow!
    var web: WKWebView!
    var server: Process?

    func applicationDidFinishLaunching(_ n: Notification) {
        buildMenu()
        startServer()
        buildWindow()
        loadWhenReady(attempt: 0)
    }

    // MARK: Server

    func startServer() {
        guard let python = bundledPython() else {
            fail("Python fehlt im Programm. Bitte Flurakio Buchhaltung neu herunterladen.")
            return
        }
        let p = Process()
        p.executableURL = python
        // -E -s ignore the user's own Python settings, -B writes no cache files into the signed app
        // (not -I: that would hide server.py's own modules next to it)
        p.arguments = ["-E", "-s", "-B", "server.py", "--kein-browser", "--port", "\(port)"]
        p.currentDirectoryURL = Bundle.main.resourceURL!.appendingPathComponent("App")
        // the server watches this process id and quits by itself when the window program is gone
        var env = ProcessInfo.processInfo.environment
        env["FLURAKIO_ELTERN"] = "\(ProcessInfo.processInfo.processIdentifier)"
        if env["LANG"] == nil { env["LANG"] = "de_DE.UTF-8" }
        p.environment = env
        do { try p.run() } catch { fail("Der Programmteil konnte nicht starten: \(error.localizedDescription)") }
        server = p
    }

    func loadWhenReady(attempt: Int) {
        if portIsOpen(port) || attempt > 100 { web.load(URLRequest(url: address)); return }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { self.loadWhenReady(attempt: attempt + 1) }
    }

    func applicationWillTerminate(_ n: Notification) { server?.terminate() }
    func applicationShouldTerminateAfterLastWindowClosed(_ s: NSApplication) -> Bool { true }

    func fail(_ message: String) {
        let a = NSAlert()
        a.messageText = message
        a.runModal()
        NSApp.terminate(nil)
    }

    // MARK: Window

    func buildWindow() {
        let config = WKWebViewConfiguration()
        web = WKWebView(frame: .zero, configuration: config)
        web.uiDelegate = self
        web.navigationDelegate = self
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1360, height: 860),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
                          backing: .buffered, defer: false)
        window.title = TITLE
        window.titlebarAppearsTransparent = true
        window.backgroundColor = NSColor(red: 0.055, green: 0.094, blue: 0.220, alpha: 1)
        window.contentView = web
        window.setFrameAutosaveName("FlurakioBuchhaltungWindow")
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    // Server not ready yet: try again instead of showing a blank page
    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { w.load(URLRequest(url: self.address)) }
    }

    // MARK: Dialogs the web page asks for (file picker, confirm, alert, input)

    func webView(_ w: WKWebView, runOpenPanelWith p: WKOpenPanelParameters, initiatedByFrame f: WKFrameInfo,
                 completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = p.allowsMultipleSelection
        panel.canChooseDirectories = false
        panel.beginSheetModal(for: window) { completionHandler($0 == .OK ? panel.urls : nil) }
    }

    func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo,
                 completionHandler: @escaping (Bool) -> Void) {
        let a = NSAlert()
        a.messageText = m
        a.addButton(withTitle: "OK")
        a.addButton(withTitle: "Abbrechen")
        a.beginSheetModal(for: window) { completionHandler($0 == .alertFirstButtonReturn) }
    }

    func webView(_ w: WKWebView, runJavaScriptAlertPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo,
                 completionHandler: @escaping () -> Void) {
        let a = NSAlert()
        a.messageText = m
        a.beginSheetModal(for: window) { _ in completionHandler() }
    }

    func webView(_ w: WKWebView, runJavaScriptTextInputPanelWithPrompt p: String, defaultText d: String?,
                 initiatedByFrame f: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        let a = NSAlert()
        a.messageText = p
        let field = NSTextField(frame: NSRect(x: 0, y: 0, width: 280, height: 24))
        field.stringValue = d ?? ""
        a.accessoryView = field
        a.addButton(withTitle: "OK")
        a.addButton(withTitle: "Abbrechen")
        a.beginSheetModal(for: window) { completionHandler($0 == .alertFirstButtonReturn ? field.stringValue : nil) }
    }

    // MARK: Downloads (CSV, invoices, backups) go to the Downloads folder

    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let download = a.shouldPerformDownload || (a.request.url?.query ?? "").contains("download=1")
        decisionHandler(download ? .download : .allow)
    }

    func webView(_ w: WKWebView, decidePolicyFor r: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        let header = (r.response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Disposition") ?? ""
        decisionHandler(header.lowercased().hasPrefix("attachment") || !r.canShowMIMEType ? .download : .allow)
    }

    func webView(_ w: WKWebView, navigationAction a: WKNavigationAction, didBecome d: WKDownload) { d.delegate = self }
    func webView(_ w: WKWebView, navigationResponse r: WKNavigationResponse, didBecome d: WKDownload) { d.delegate = self }

    // Links that want a new window open in the normal browser
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction,
                 windowFeatures f: WKWindowFeatures) -> WKWebView? {
        if let u = a.request.url { NSWorkspace.shared.open(u) }
        return nil
    }

    func download(_ d: WKDownload, decideDestinationUsing r: URLResponse, suggestedFilename name: String,
                  completionHandler: @escaping (URL?) -> Void) {
        let folder = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask)[0]
        var target = folder.appendingPathComponent(name), i = 2
        let base = (name as NSString).deletingPathExtension, ext = (name as NSString).pathExtension
        while FileManager.default.fileExists(atPath: target.path) {
            target = folder.appendingPathComponent("\(base)_\(i).\(ext)"); i += 1
        }
        completionHandler(target)
    }

    func downloadDidFinish(_ d: WKDownload) {
        NSWorkspace.shared.open(FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask)[0])
    }

    // MARK: Menu

    func buildMenu() {
        let main = NSMenu()

        let app = NSMenuItem(); let appMenu = NSMenu()
        appMenu.addItem(withTitle: "Über \(TITLE)", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "\(TITLE) ausblenden", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        let others = NSMenuItem(title: "Andere ausblenden", action: #selector(NSApplication.hideOtherApplications(_:)), keyEquivalent: "h")
        others.keyEquivalentModifierMask = [.command, .option]
        appMenu.addItem(others)
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "\(TITLE) beenden", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        app.submenu = appMenu; main.addItem(app)

        let edit = NSMenuItem(); let editMenu = NSMenu(title: "Bearbeiten")
        editMenu.addItem(withTitle: "Widerrufen", action: Selector(("undo:")), keyEquivalent: "z")
        editMenu.addItem(withTitle: "Ausschneiden", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "Kopieren", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "Einfügen", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        editMenu.addItem(withTitle: "Alles auswählen", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        edit.submenu = editMenu; main.addItem(edit)

        let view = NSMenuItem(); let viewMenu = NSMenu(title: "Darstellung")
        let reload = NSMenuItem(title: "Neu laden", action: #selector(reloadPage), keyEquivalent: "r")
        reload.target = self
        viewMenu.addItem(reload)
        view.submenu = viewMenu; main.addItem(view)

        let win = NSMenuItem(); let winMenu = NSMenu(title: "Fenster")
        winMenu.addItem(withTitle: "Im Dock ablegen", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        winMenu.addItem(withTitle: "Zoomen", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        win.submenu = winMenu; main.addItem(win); NSApp.windowsMenu = winMenu

        NSApp.mainMenu = main
    }

    @objc func reloadPage() { web?.reload() }
}

let app = NSApplication.shared
let controller = AppController()
app.delegate = controller
app.setActivationPolicy(.regular)
app.run()

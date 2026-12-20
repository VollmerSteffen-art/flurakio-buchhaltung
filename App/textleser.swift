// Liest Text aus PDF oder Bild mit macOS-Bordmitteln (PDFKit, Vision). Keine Zusatzpakete.
// Aufruf: textleser <datei>   Ausgabe: erste Zeile "QUELLE:pdftext|ocr", danach der Text.
import AppKit
import Foundation
import PDFKit
import Vision

func ocr(_ bild: CGImage) -> String {
    let anfrage = VNRecognizeTextRequest()
    anfrage.recognitionLevel = .accurate
    anfrage.recognitionLanguages = ["de-DE", "en-US"]
    anfrage.usesLanguageCorrection = true
    try? VNImageRequestHandler(cgImage: bild, options: [:]).perform([anfrage])
    return (anfrage.results ?? []).compactMap { $0.topCandidates(1).first?.string }.joined(separator: "\n")
}

let url = URL(fileURLWithPath: CommandLine.arguments[1])
var text = ""
var quelle = "pdftext"
if url.pathExtension.lowercased() == "pdf", let dok = PDFDocument(url: url) {
    for i in 0..<min(dok.pageCount, 6) {
        guard let seite = dok.page(at: i) else { continue }
        let t = seite.string ?? ""
        if t.trimmingCharacters(in: .whitespacesAndNewlines).count > 40 { text += t + "\n"; continue }
        quelle = "ocr"
        let r = seite.bounds(for: .mediaBox)
        let bild = seite.thumbnail(of: NSSize(width: r.width * 3, height: r.height * 3), for: .mediaBox)
        if let cg = bild.cgImage(forProposedRect: nil, context: nil, hints: nil) { text += ocr(cg) + "\n" }
    }
} else if let bild = NSImage(contentsOf: url), let cg = bild.cgImage(forProposedRect: nil, context: nil, hints: nil) {
    quelle = "ocr"
    text = ocr(cg)
}
print("QUELLE:" + quelle)
print(text)

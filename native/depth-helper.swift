// depth-helper <model.mlmodelc>: how near everything in a picture is, found on the Neural Engine so the graphics card is left to draw.
// Asked:    "DPTH" u32 id, u32 width, u32 height, then width × height RGBA bytes, at the model's own size.
// Answered: "DPTH" u32 id, u32 width, u32 height, u32 microseconds, then width × height Float16, row 0 at the top. Bigger is nearer.
// The first answer has id 0xFFFFFFFF and no picture: ready. It stops when stdin closes, so it never outlives the app.
import CoreML
import CoreVideo
import Foundation

func fail(_ text: String) -> Never { FileHandle.standardError.write((text + "\n").data(using: .utf8)!); exit(1) }
guard CommandLine.arguments.count == 2 else { fail("usage: depth-helper model.mlmodelc") }

let configuration = MLModelConfiguration()
configuration.computeUnits = .cpuAndNeuralEngine
let model: MLModel
do { model = try MLModel(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]), configuration: configuration) } catch { fail("load: \(error)") }
guard let shape = model.modelDescription.inputDescriptionsByName["image"]?.imageConstraint else { fail("no image input") }
let width = shape.pixelsWide, height = shape.pixelsHigh, frameBytes = width * height * 4, depthBytes = width * height * 2

func buffer(_ format: OSType) -> CVPixelBuffer {
  var made: CVPixelBuffer?
  CVPixelBufferCreate(nil, width, height, format, [kCVPixelBufferIOSurfacePropertiesKey: [:]] as CFDictionary, &made)
  guard let made else { fail("no pixel buffer") }
  return made
}
let input = buffer(kCVPixelFormatType_32BGRA), output = buffer(kCVPixelFormatType_OneComponent16Half)
let features = try MLDictionaryFeatureProvider(dictionary: ["image": MLFeatureValue(pixelBuffer: input)])
let options = MLPredictionOptions()
options.outputBackings = ["depth": output]

func fill(_ rgba: UnsafePointer<UInt8>) {
  CVPixelBufferLockBaseAddress(input, []); defer { CVPixelBufferUnlockBaseAddress(input, []) }
  let base = CVPixelBufferGetBaseAddress(input)!, row = CVPixelBufferGetBytesPerRow(input)
  for y in 0..<height {
    let to = (base + y * row).assumingMemoryBound(to: UInt32.self)
    (rgba + y * width * 4).withMemoryRebound(to: UInt32.self, capacity: width) { from in
      for x in 0..<width { let p = from[x]; to[x] = (p & 0xFF00FF00) | ((p & 0xFF) << 16) | ((p >> 16) & 0xFF) }
    }
  }
}
func infer() -> UInt32 {
  let started = DispatchTime.now().uptimeNanoseconds
  do {
    let found = try model.prediction(from: features, options: options)
    guard found.featureValue(for: "depth")?.imageBufferValue === output else { fail("the model did not write its answer in place") }
  } catch { fail("predict: \(error)") }
  return UInt32((DispatchTime.now().uptimeNanoseconds - started) / 1000)
}
func copyDepth(_ to: UnsafeMutableRawPointer) {
  CVPixelBufferLockBaseAddress(output, .readOnly); defer { CVPixelBufferUnlockBaseAddress(output, .readOnly) }
  let base = CVPixelBufferGetBaseAddress(output)!, row = CVPixelBufferGetBytesPerRow(output)
  for y in 0..<height { memcpy(to + y * width * 2, base + y * row, width * 2) }
}
func readAll(_ to: UnsafeMutableRawPointer, _ count: Int) -> Bool {
  var got = 0
  while got < count { let n = read(0, to + got, count - got); if n < 0 && errno == EINTR { continue }; if n <= 0 { return false }; got += n }
  return true
}
func writeAll(_ from: UnsafeRawPointer, _ count: Int) {
  var put = 0
  while put < count { let n = write(1, from + put, count - put); if n < 0 && errno == EINTR { continue }; if n <= 0 { exit(0) }; put += n }
}
func head(_ to: UnsafeMutableRawPointer, _ id: UInt32, _ microseconds: UInt32) {
  for (i, value) in [magic, id, UInt32(width), UInt32(height), microseconds].enumerated() { to.storeBytes(of: value, toByteOffset: i * 4, as: UInt32.self) }
}

signal(SIGPIPE, SIG_IGN)
let magic: UInt32 = 0x48545044 // "DPTH", little-endian
let frame = UnsafeMutablePointer<UInt8>.allocate(capacity: frameBytes)
let answer = UnsafeMutableRawPointer.allocate(byteCount: 20 + depthBytes, alignment: 16)
var asked = [UInt32](repeating: 0, count: 4)
head(answer, .max, infer())
writeAll(answer, 20)
while asked.withUnsafeMutableBytes({ readAll($0.baseAddress!, 16) }) {
  guard asked[0] == magic, asked[2] == width, asked[3] == height else { fail("bad request") }
  guard readAll(frame, frameBytes) else { break }
  fill(frame)
  let microseconds = infer()
  head(answer, asked[1], microseconds)
  copyDepth(answer + 20)
  writeAll(answer, 20 + depthBytes)
}

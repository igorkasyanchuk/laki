// a zip of its parts, for the tests' .pptx and .docx (deflated, no ZIP64)
import { crc32, deflateRawSync } from 'node:zlib'

export function zip(parts: Record<string, string | Buffer>) {
  const local: Buffer[] = []
  const central: Buffer[] = []
  let at = 0
  for (const [name, text] of Object.entries(parts)) {
    const raw = Buffer.from(text)
    const data = deflateRawSync(raw)
    const n = Buffer.from(name)
    const head = Buffer.alloc(30)
    head.writeUInt32LE(0x04034b50, 0)
    head.writeUInt16LE(8, 8)
    head.writeUInt32LE(crc32(raw), 14)
    head.writeUInt32LE(data.length, 18)
    head.writeUInt32LE(raw.length, 22)
    head.writeUInt16LE(n.length, 26)
    const dirent = Buffer.alloc(46)
    dirent.writeUInt32LE(0x02014b50, 0)
    dirent.writeUInt16LE(8, 10)
    dirent.writeUInt32LE(crc32(raw), 16)
    dirent.writeUInt32LE(data.length, 20)
    dirent.writeUInt32LE(raw.length, 24)
    dirent.writeUInt16LE(n.length, 28)
    dirent.writeUInt32LE(at, 42)
    local.push(head, n, data)
    central.push(dirent, n)
    at += 30 + n.length + data.length
  }
  const dir = Buffer.concat(central)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(central.length / 2, 8)
  end.writeUInt16LE(central.length / 2, 10)
  end.writeUInt32LE(dir.length, 12)
  end.writeUInt32LE(at, 16)
  return Buffer.concat([...local, dir, end])
}

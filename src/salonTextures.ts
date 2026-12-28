import * as T from 'three'

type Brush = CanvasRenderingContext2D

export function surface(width: number, height: number, draw: (c: Brush) => void) {
  const board = document.createElement('canvas')
  board.width = width
  board.height = height
  draw(board.getContext('2d')!)
  const result = new T.CanvasTexture(board)
  result.wrapS = result.wrapT = T.RepeatWrapping
  result.anisotropy = 4
  result.colorSpace = T.SRGBColorSpace
  return result
}

export function grain(random: () => number) {
  return surface(1024, 512, (c) => {
    const field = c.createImageData(1024, 512)
    const pores = Float32Array.from({ length: 512 }, () => random() * 0.12 - 0.06)
    for (let x = 0; x < 1024; x++) {
      const t = (x * Math.PI) / 512
      const wave = 4 * Math.sin(t) + 2 * Math.sin(2 * t + 3)
      const pull = Math.sin(t * 3 + 2)
      const curl = Math.cos(t * 2 + 3)
      for (let y = 0; y < 512; y++) {
        const a = (y * Math.PI) / 256
        const phase =
          y + wave * (1 + Math.sin(3 * a)) + 3 * pull * Math.sin(a * 5) + 2 * curl * Math.cos(a * 6)
        const p = (phase * Math.PI) / 256
        const b = Math.cos(33 * p + Math.cos(13 * p + pull) + 4 * Math.sin(8 * p))
        const quarterSawn = Math.sin(57 * p + 2 * Math.sin(p * 5) + 10 * Math.cos(p * 2))
        const value =
          0.815 +
          Math.cos(a * 6 + pull * 0.8) * 0.066 +
          Math.sin(p * 11) * 0.035 +
          b * 0.045 +
          quarterSawn * 0.03 +
          pores[Math.floor(phase * 1.6) & 511] +
          (random() - 0.5) * 0.09 -
          0.15 * Math.pow(Math.max(0, b), 15)
        let offset = (y * 1024 + x) * 4
        field.data[offset++] = 262 * value
        field.data[offset++] = 242 * value
        field.data[offset++] = 239 * value
        field.data[offset] = 255
      }
    }
    c.putImageData(field, 0, 0)
    for (let i = 0; i < 11500; i++) {
      c.fillStyle = i % 4 === 0 ? 'rgba(252,238,212,.24)' : 'rgba(61,32,17,.22)'
      c.fillRect(random() * 1024, random() * 512, 1 + random() * 18, random() * 1.1)
    }
  })
}

// Each parallel row advances by one board width on both axes.
// Rotating the full tile leaves equal-size, square, seamless repeat cells.
export function parquet(wood: T.CanvasTexture, random: () => number) {
  return surface(2048, 2048, (c) => {
    c.translate(1024, 1024)
    c.rotate(-Math.PI / 4)
    const s = 2048 / (24 * Math.SQRT2)
    c.scale(s, s)
    c.fillStyle = '#271911'
    c.fillRect(-30, -30, 60, 60)
    const cuts = Array.from({ length: 24 * 4 * 2 }, () => [
      Math.floor(random() * 196),
      Math.floor(random() * 338),
      random(),
    ])
    function lay(x: number, y: number, vertical: boolean, tile: number) {
      const [u, v, shadow] = cuts[tile * 2 + (vertical ? 1 : 0)]
      c.save()
      c.translate(x, y)
      if (vertical) c.rotate(Math.PI / 2)
      c.drawImage(wood.image, u, v, 810, 135, 0.006, 0.006, 5.988, 0.988)
      const vShade = shadow
      c.fillStyle = 'rgba(54,25,6,' + (0.035 + 0.3 * vShade) + ')'
      c.fillRect(0, 0, 6, 1)
      c.fillStyle = 'rgba(29,12,0,.5)'
      c.fillRect(0, 0, 6, 0.019)
      c.fillRect(0, 0, 0.017, 1)
      c.fillStyle = 'rgba(255,220,185,.45)'
      c.fillRect(0.017, 0.019, 5.98, 0.01)
      c.fillRect(5.98, 0, 0.012, 0.98)
      c.restore()
    }
    for (let m = -5; m <= 5; m++)
      for (let n = -26; n <= 26; n++) {
        const x = m * 6 + n,
          y = n - m * 6
        const tile = ((m + 8) % 4) * 24 + ((n + 48) % 24)
        lay(x, y, false, tile)
        lay(x + 7, y - 5, true, tile)
      }
  })
}

export function fabric(random: () => number) {
  return surface(128, 128, (c) => {
    c.fillStyle = '#efefef'
    c.fillRect(0, 0, 128, 128)
    for (let i = 0; i < 128; i += 2) {
      c.fillStyle = 'rgba(11,5,3,' + (random() * 0.09 + 0.03) + ')'
      c.fillRect(i, 0, 1, 128)
      c.fillRect(0, i, 128, 1)
    }
    c.strokeStyle = 'rgba(45,30,10,.11)'
    c.lineWidth = 1
    for (let i = -128; i < 128; i += 4) {
      c.beginPath()
      c.moveTo(i, 0)
      c.lineTo(i + 128, 128)
      c.stroke()
    }
  })
}

export function nameplate() {
  return surface(2048, 360, (c) => {
    const ink = c.createLinearGradient(0, 66, 0, 300)
    ink.addColorStop(0, '#bf8954')
    ink.addColorStop(0.37, '#fff1c9')
    ink.addColorStop(0.58, '#ddb37d')
    ink.addColorStop(1, '#b78351')
    c.fillStyle = ink
    c.textAlign = 'center'
    c.font = '205px "Times New Roman",serif'
    const name = 'BELLORI'
    for (let i = 0; i < name.length; i++) c.fillText(name[i], 1024 + (i - 3) * 209, 211)
    c.font = '59px "Times New Roman",serif'
    const line = 'SARTORIA'
    for (let i = 0; i < line.length; i++) c.fillText(line[i], 1024 + (i - 3.5) * 77, 315)
    for (const polarity of [-1, 1]) {
      c.fillRect(1024 + polarity * 350, 295, polarity * 145, 3)
      c.save()
      c.translate(1024 + polarity * 536, 296)
      c.rotate(Math.PI / 4)
      c.fillRect(-8, -8, 16, 16)
      c.restore()
    }
  })
}

export function lightField() {
  return surface(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (const [p, v] of [
      [0, 1],
      [0.1, 0.82],
      [0.28, 0.5],
      [0.5, 0.24],
      [0.75, 0.06],
      [1, 0],
    ])
      g.addColorStop(p, 'rgba(255,216,160,' + v + ')')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
}

export function lampshade() {
  return surface(256, 256, (c) => {
    const grad = c.createLinearGradient(0, 0, 0, 256)
    grad.addColorStop(0, '#cf8449')
    grad.addColorStop(0.22, '#f5bc76')
    grad.addColorStop(0.49, '#ffedc5')
    grad.addColorStop(0.84, '#ffeaba')
    grad.addColorStop(1, '#ecac61')
    c.fillStyle = grad
    c.fillRect(0, 0, 256, 256)
    c.fillStyle = 'rgba(89,33,10,.135)'
    for (let i = 0; i <= 256; i += 4) c.fillRect(i, 0, 0.9, 256)
    c.fillRect(0, 3, 256, 4)
    c.fillRect(0, 249, 256, 3)
  })
}

// Three matched pattern plates. The same atlas is used on the two sides of the door.
export function patternPlates() {
  return surface(1152, 704, (c) => {
    for (let k = 0; k < 3; k++) {
      c.save()
      c.translate(k * 384, 0)
      c.beginPath()
      c.rect(0, 0, 384, 704)
      c.clip()
      const page = c.createRadialGradient(192, 296, 16, 192, 296, 419)
      const blueprint = k === 1
      page.addColorStop(0, blueprint ? '#465254' : '#e6d4ae')
      page.addColorStop(1, blueprint ? '#242c30' : '#b59c73')
      c.fillStyle = page
      c.fillRect(0, 0, 384, 704)
      const ink = blueprint ? '#eadcbe' : '#403028'
      const accent = blueprint ? '#d09e63' : '#914227'
      c.strokeStyle = ink
      c.fillStyle = ink
      c.textAlign = 'center'
      c.lineWidth = 2
      c.strokeRect(14, 14, 356, 676)
      c.lineWidth = 0.8
      c.strokeRect(19, 19, 346, 666)
      c.font = 'bold 20px "Times New Roman",serif'
      c.fillText('B E L L O R I', 192, 62)
      c.font = 'italic 17px "Times New Roman",serif'
      c.fillText(['Tavola  I', 'Tavola  II', 'Tavola  III'][k], 192, 96)
      c.fillText(['Giacca classica', 'Pantalone', 'Panciotto'][k], 192, 650)
      c.globalAlpha = 0.24
      c.lineWidth = 0.7
      for (let x = 42; x <= 342; x += 15) c.fillRect(x, 123, 0.8, 465)
      for (let y = 123; y <= 588; y += 15) c.fillRect(42, y, 300, 0.8)
      c.globalAlpha = 1
      c.lineWidth = 2.4
      c.translate(192, 0)
      const outline = [
        'M 0 171 L -41 171 L -55 191 L -124 216 Q -154 261 -144 508 L -114 512 L -88 313 L -76 405 L -87 546 Q -7 552 0 510',
        'M 0 144 L -95 144 Q -105 277 -78 559 L -23 559 L 0 252',
        'M 0 205 L -43 169 L -109 196 Q -79 307 -120 310 L -100 485 L -42 542 L 0 498',
      ][k]
      const detail = [
        'M -120 213 Q -98 217 -88 313 M -43 171 L -72 240 L -53 248 L -68 261 L 0 391 M -53 191 L 0 391 L 0 512 M -65 426 L -23 426 L -23 440 L -65 440 Z M -144 493 L -112 497',
        'M -91 184 L 0 184 M -96 240 L -61 183 M -57 184 L -51 558 M -78 542 L -22 542 M -77 145 L -72 183 M -29 145 L -26 183',
        'M -44 169 L 0 345 L 0 498 M -60 180 L -79 253 L 0 345 M -78 440 L -34 440 L -34 429 L -78 429 Z M -82 326 L -44 326',
      ][k]
      for (const flip of [-1, 1]) {
        c.save()
        c.scale(flip, 1)
        c.stroke(new Path2D(outline))
        c.lineWidth = 1.7
        c.stroke(new Path2D(detail))
        c.restore()
      }
      if (k !== 1)
        for (let j = 0; j < 4; j++) {
          c.beginPath()
          c.arc(7, (k === 0 ? 397 : 349) + j * 33, 3.5, 0, 2 * Math.PI)
          c.fill()
        }
      c.fillStyle = c.strokeStyle = accent
      c.lineWidth = 1.3
      c.setLineDash([7, 3])
      c.font = 'italic 14px serif'
      for (const [h, t] of [
        [191, 'A'],
        [312, 'B'],
        [428, 'C'],
        [544, 'D'],
      ] as const) {
        c.beginPath()
        c.moveTo(-159, h)
        c.lineTo(156, h)
        c.stroke()
        c.fillText(t, -158, h - 5)
      }
      c.restore()
    }
  })
}

/**
 * 만화 말풍선 자동 감지 (OpenCV findContours 동일 원리)
 *
 * API 좌표에 의존하지 않고 이미지 전체를 스캔해서
 * 흰색 닫힌 영역을 직접 찾아냅니다.
 * 이후 각 API 번역 결과를 가장 가까운 감지 버블에 매핑합니다.
 */

export interface DetectedBubble {
  x: number; y: number; width: number; height: number
}

interface Region {
  x: number; y: number; width: number; height: number
  pixelCount: number
  darkCount: number    // 내부 어두운 픽셀 수 (텍스트 지시자)
}

const BRIGHT     = 215   // 이 이상 → 버블 내부 (패널 배경보다 더 엄격하게)
const MEDIUM     = 160   // 이 이상 → 얇은 텍스트 획, 가교 허용
const MAX_PIXELS = 60_000   // 이 이상이면 패널 배경으로 새어남 → 제외

/** 픽셀 밝기 (0-255) */
function brt(data: Uint8ClampedArray, i: number): number {
  return (data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2]) / 3
}

/**
 * (startX, startY)에서 BFS 홍수채움.
 * 밝은 픽셀을 채우고, 얇은 어두운 획(텍스트)은 건너뜀.
 * visited 배열에 방문 표시 후 Region 반환.
 */
function bfsRegion(
  data: Uint8ClampedArray, visited: Uint8Array,
  W: number, H: number, startX: number, startY: number
): Region | null {
  const start = startY * W + startX
  if (visited[start]) return null

  const queue: number[] = [start]
  visited[start] = 1
  let head = 0, count = 0
  let minX = startX, maxX = startX, minY = startY, maxY = startY

  let darkCount = 0

  while (head < queue.length) {
    if (count++ > MAX_PIXELS) return null

    const idx = queue[head++]
    const px  = idx % W
    const py  = Math.floor(idx / W)
    if (px < minX) minX = px
    if (px > maxX) maxX = px
    if (py < minY) minY = py
    if (py > maxY) maxY = py

    const neighbors = [
      px > 0     ? idx - 1 : -1,
      px < W - 1 ? idx + 1 : -1,
      py > 0     ? idx - W : -1,
      py < H - 1 ? idx + W : -1,
    ]

    for (const n of neighbors) {
      if (n < 0 || visited[n]) continue
      const b = brt(data, n)

      if (b >= BRIGHT) {
        visited[n] = 1
        queue.push(n)
      } else if (b >= MEDIUM) {
        // 얇은 텍스트 획 — 반대편이 밝으면 가교
        const nx = n % W, ny = Math.floor(n / W)
        const nx2 = nx + (nx - px), ny2 = ny + (ny - py)
        if (nx2 >= 0 && nx2 < W && ny2 >= 0 && ny2 < H) {
          if (!visited[ny2 * W + nx2] && brt(data, ny2 * W + nx2) >= BRIGHT) {
            visited[n] = 1
            queue.push(n)
          }
        }
      } else {
        // 진한 어둠 = 텍스트 획 카운트
        darkCount++
      }
    }
  }

  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1, pixelCount: count, darkCount }
}

/** 유효한 말풍선인지 판별 */
function isValidBubble(r: Region, W: number, H: number): boolean {
  // ── 최소 크기 ─────────────────────────────────────────────────────────
  if (r.pixelCount < 300) return false
  if (r.width < 20 || r.height < 20) return false

  // ── 이미지 가장자리에 닿으면 페이지 여백/배경 → 제외 ───────────────────
  const EDGE = 3
  if (r.x <= EDGE || r.y <= EDGE) return false
  if (r.x + r.width  >= W - EDGE) return false
  if (r.y + r.height >= H - EDGE) return false

  // ── 너무 크면 패널 배경 ─────────────────────────────────────────────
  if (r.pixelCount > W * H * 0.12) return false
  if (r.width > W * 0.60 || r.height > H * 0.60) return false
  // 스캔 이미지 기준 절대 크기 상한: 500px 이상이면 패널 배경
  if (r.width > 500 || r.height > 600) return false

  // ── 극단적 종횡비 제외 ────────────────────────────────────────────────
  const asp = r.width / r.height
  if (asp < 0.12 || asp > 8) return false

  // ── 텍스트 밀도 체크: 진짜 말풍선은 내부에 텍스트(어두운 픽셀)가 있음 ──
  // darkCount/pixelCount: 3%~50% 범위 → 텍스트 있는 말풍선
  // 0%에 가까우면 폭발 흰 공간, 너무 높으면 다른 패턴
  // 0.01 이상 → 텍스트 있는 버블 / 미만 → 폭발 흰 공간 (텍스트 없음)
  const darkRatio = r.darkCount / r.pixelCount
  if (darkRatio < 0.010 || darkRatio > 0.60) return false

  return true
}

/**
 * 이미지 전체를 스캔해 말풍선으로 보이는 모든 닫힌 흰색 영역을 반환.
 * OpenCV findContours + 넓이·위치 필터와 동일한 역할.
 */
async function scanPageBubbles(imageSrc: string): Promise<DetectedBubble[]> {
  return new Promise(resolve => {
    const img = new Image()
    img.onerror = () => resolve([])
    img.onload  = () => {
      const W = img.naturalWidth
      const H = img.naturalHeight
      if (!W || !H) { resolve([]); return }

      const canvas = document.createElement('canvas')
      canvas.width = W; canvas.height = H
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(img, 0, 0)
      const { data } = ctx.getImageData(0, 0, W, H)

      const visited = new Uint8Array(W * H)
      const bubbles: DetectedBubble[] = []

      // 4픽셀 간격 스캔 — 버블은 최소 20px이라 반드시 포착됨
      const STEP = 4
      for (let y = STEP; y < H - STEP; y += STEP) {
        for (let x = STEP; x < W - STEP; x += STEP) {
          const idx = y * W + x
          if (visited[idx] || brt(data, idx) < BRIGHT) continue

          const region = bfsRegion(data, visited, W, H, x, y)
          if (region && isValidBubble(region, W, H)) {
            bubbles.push({ x: region.x, y: region.y, width: region.width, height: region.height })
          }
        }
      }

      resolve(bubbles)
    }
    img.src = imageSrc
  })
}

/**
 * API 힌트를 감지된 버블에 매핑.
 * 거리 + 크기 유사도를 함께 고려해 가장 적합한 버블 선택.
 */
function matchToNearestBubble(
  hcx: number, hcy: number,
  hintW: number, hintH: number,
  detected: DetectedBubble[],
  usedSet: Set<number>
): DetectedBubble | null {
  if (detected.length === 0) return null

  const hintArea = hintW * hintH
  const hintDiag = Math.hypot(hintW, hintH)

  let bestScore = Infinity
  let bestIdx   = -1

  detected.forEach((b, i) => {
    if (usedSet.has(i)) return

    // ── 크기 사전 필터: 힌트 면적의 35%~350% 범위만 허용 ──────────────────
    const detArea = b.width * b.height
    if (detArea < hintArea * 0.35 || detArea > hintArea * 3.5) return

    const bcx  = b.x + b.width  / 2
    const bcy  = b.y + b.height / 2

    // 정규화된 거리 (힌트 대각선 기준)
    const dist     = Math.hypot(bcx - hcx, bcy - hcy)
    const normDist = dist / hintDiag

    // 크기 유사도 (넓이 비율 — 비슷할수록 0에 가까움)
    const sizeRatio = Math.max(hintArea, detArea) / Math.max(1, Math.min(hintArea, detArea))
    const normSize  = Math.min(sizeRatio - 1, 4) / 4   // 0=동일, 1=4배 이상

    // 종합 점수 (낮을수록 좋음) — 거리 60% + 크기 40%
    const score = normDist * 0.6 + normSize * 0.4

    if (score < bestScore) { bestScore = score; bestIdx = i }
  })

  if (bestIdx < 0) return null

  // 힌트 크기의 5배 이상 거리이면 fallback
  const bcx = detected[bestIdx].x + detected[bestIdx].width  / 2
  const bcy = detected[bestIdx].y + detected[bestIdx].height / 2
  const dist = Math.hypot(bcx - hcx, bcy - hcy)
  if (dist > Math.max(hintW, hintH) * 5.0) return null

  console.log(`[BubbleDetector] matched (${Math.round(hcx)},${Math.round(hcy)}) -> (${Math.round(detected[bestIdx].x)},${Math.round(detected[bestIdx].y)}) ${Math.round(detected[bestIdx].width)}x${Math.round(detected[bestIdx].height)} score=${bestScore.toFixed(2)}`)
  usedSet.add(bestIdx)
  return detected[bestIdx]
}

// ─── 뾰족형(jagged) 버블 전용 Wide-Bridge BFS ──────────────────────────────────
// 스파이크 사이 좁은 어두운 틈(최대 BRIDGE_W px)을 건너뛰어 내부를 채웁니다.

function bfsRegionWide(
  data: Uint8ClampedArray,
  W: number, H: number,
  startX: number, startY: number,
  bridgeW: number = 5
): Region | null {
  const visited = new Uint8Array(W * H)   // 독립 visited (전체 스캔과 분리)
  const start = startY * W + startX
  if (brt(data, start) < BRIGHT - 10) return null  // 씨드가 충분히 밝지 않음

  const queue: number[] = [start]
  visited[start] = 1
  let head = 0, count = 0, darkCount = 0
  let minX = startX, maxX = startX, minY = startY, maxY = startY

  while (head < queue.length) {
    if (count++ > MAX_PIXELS) return null
    const idx = queue[head++]
    const px  = idx % W, py = Math.floor(idx / W)
    if (px < minX) minX = px; if (px > maxX) maxX = px
    if (py < minY) minY = py; if (py > maxY) maxY = py

    const dirs = [[-1,0],[1,0],[0,-1],[0,1]]
    for (const [dx, dy] of dirs) {
      // 최대 bridgeW 픽셀씩 앞을 탐색 — 밝은 픽셀에 닿으면 경로 전체 채움
      let bridged = false
      for (let step = 1; step <= bridgeW; step++) {
        const nx = px + dx * step
        const ny = py + dy * step
        if (nx < 0 || nx >= W || ny < 0 || ny >= H) break

        const ni  = ny * W + nx
        const nb  = brt(data, ni)

        if (visited[ni]) { bridged = true; break }

        if (nb >= BRIGHT - 10) {
          // 밝은 픽셀 도달 → 경로의 모든 픽셀 채움
          for (let s = 1; s <= step; s++) {
            const fi = (py + dy * s) * W + (px + dx * s)
            if (!visited[fi]) { visited[fi] = 1; queue.push(fi) }
          }
          bridged = true; break
        } else if (nb < MEDIUM) {
          darkCount++
        }
        // medium 픽셀은 그냥 통과
      }
      if (!bridged) {
        // bridgeW 안에 밝은 픽셀 없음 → 이 방향은 막힘
        const ni = (py + dy) * W + (px + dx)
        if (ni >= 0 && ni < W * H && !visited[ni] && brt(data, ni) < MEDIUM) {
          darkCount++
        }
      }
    }
  }

  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1, pixelCount: count, darkCount }
}

/**
 * 뾰족형 버블 전용 감지:
 * 힌트 영역 내 밝은 씨드 후보를 여럿 시도,
 * Wide-Bridge BFS로 스파이크를 건너뛰며 내부 채움.
 */
async function detectJaggedBubble(
  imageSrc: string,
  hintCx: number, hintCy: number,
  hintW: number, hintH: number,
  imageWidth: number, imageHeight: number
): Promise<DetectedBubble | null> {
  return new Promise(resolve => {
    const img = new Image()
    img.onerror = () => resolve(null)
    img.onload  = () => {
      const W = img.naturalWidth, H = img.naturalHeight
      if (!W || !H) { resolve(null); return }

      const canvas = document.createElement('canvas')
      canvas.width = W; canvas.height = H
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(img, 0, 0)
      const { data } = ctx.getImageData(0, 0, W, H)

      // 힌트 영역 내 밝은 픽셀을 씨드 후보로 수집 (4px 간격)
      const pad  = 0.4
      const sx   = Math.max(2, Math.floor(hintCx - hintW * (0.5 + pad)))
      const sy   = Math.max(2, Math.floor(hintCy - hintH * (0.5 + pad)))
      const ex   = Math.min(W - 2, Math.ceil(hintCx + hintW * (0.5 + pad)))
      const ey   = Math.min(H - 2, Math.ceil(hintCy + hintH * (0.5 + pad)))

      const seeds: { x: number; y: number; b: number }[] = []
      for (let y = sy; y < ey; y += 3) {
        for (let x = sx; x < ex; x += 3) {
          const b = brt(data, y * W + x)
          if (b >= BRIGHT - 10) seeds.push({ x, y, b })
        }
      }

      // 가장 밝은 씨드부터 시도
      seeds.sort((a, b) => b.b - a.b)

      let best: DetectedBubble | null = null
      let bestScore = Infinity

      for (const seed of seeds.slice(0, 20)) {
        const region = bfsRegionWide(data, W, H, seed.x, seed.y, 5)
        if (!region) continue

        // 뾰족형 버블 유효성: 일반 버블보다 크기 범위 넓게
        const area = region.width * region.height
        if (region.pixelCount < 200) continue
        if (area > W * H * 0.25) continue
        if (region.width < 15 || region.height < 15) continue

        // 힌트 중심과의 거리
        const rcx   = region.x + region.width  / 2
        const rcy   = region.y + region.height / 2
        const dist  = Math.hypot(rcx - hintCx, rcy - hintCy)
        const maxD  = Math.max(hintW, hintH) * 3.0
        if (dist > maxD) continue

        // 크기 유사도 score
        const hintArea  = hintW * hintH
        const sizeRatio = Math.max(area, hintArea) / Math.max(1, Math.min(area, hintArea))
        const score     = (dist / Math.max(hintW, hintH)) * 0.5 + Math.min(sizeRatio - 1, 4) / 4 * 0.5

        if (score < bestScore) {
          bestScore = score
          best = { x: region.x, y: region.y, width: region.width, height: region.height }
        }
      }

      if (best) console.log(`[BubbleDetector] jagged detected (${Math.round(best.x)},${Math.round(best.y)}) ${Math.round(best.width)}×${Math.round(best.height)} score=${bestScore.toFixed(2)}`)
      resolve(best)
    }
    img.src = imageSrc
  })
}

/**
 * ── 메인 함수 ──
 * API 번역 결과에 포함된 대략 좌표들을
 * 이미지 분석으로 실제 버블 위치로 보정합니다.
 *
 * @param imageSrc  페이지 이미지 (base64)
 * @param hints     API 힌트 배열 (픽셀 단위 cx, cy, width, height, shape)
 * @returns         보정된 버블 위치 (x, y, width, height) — 픽셀 단위
 */
export async function correctBubblePositions(
  imageSrc: string,
  hints: Array<{ cx: number; cy: number; width: number; height: number; shape?: string }>
): Promise<Array<{ x: number; y: number; width: number; height: number }>> {

  // 1) 이미지에서 실제 버블 모두 감지
  const detected = await scanPageBubbles(imageSrc)

  console.log('[BubbleDetector] detected:', detected.length, detected.map(b => `(${Math.round(b.x)},${Math.round(b.y)}) ${Math.round(b.width)}×${Math.round(b.height)}`).join(' | '))
  console.log('[BubbleDetector] hints:', hints.map(h => `cx=${Math.round(h.cx)},cy=${Math.round(h.cy)}`).join(' | '))

  // 2) 각 API 힌트를 가장 가까운 버블에 매핑 (1:1)
  const usedSet = new Set<number>()

  // Promise.all 사용: jagged 버블은 비동기 Wide-Bridge BFS 필요
  return Promise.all(hints.map(async hint => {
    const matched = matchToNearestBubble(hint.cx, hint.cy, hint.width, hint.height, detected, usedSet)
    if (matched) return matched

    // ── jagged 버블이면 Wide-Bridge BFS로 재시도 ─────────────────────────────
    if (hint.shape === 'jagged') {
      const jaggedResult = await detectJaggedBubble(
        imageSrc,
        hint.cx, hint.cy, hint.width, hint.height,
        0, 0  // imageWidth/Height는 내부에서 자동 취득
      )
      if (jaggedResult) return jaggedResult
    }

    // 최종 fallback → API 힌트 좌표 (화면 밖 방지)
    const fx = Math.max(0, hint.cx - hint.width  / 2)
    const fy = Math.max(0, hint.cy - hint.height / 2)
    console.log('[BubbleDetector] FALLBACK', hint.shape, Math.round(hint.cx), Math.round(hint.cy))
    return { x: fx, y: fy, width: hint.width, height: hint.height }
  }))
}

/** 이미지 자연 크기 반환 */
export function getImageNaturalSize(src: string): Promise<{ width: number; height: number }> {
  return new Promise(resolve => {
    const img = new Image()
    img.onload  = () => resolve({ width: img.naturalWidth, height: img.naturalHeight })
    img.onerror = () => resolve({ width: 0, height: 0 })
    img.src = src
  })
}

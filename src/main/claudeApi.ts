import Anthropic from '@anthropic-ai/sdk'

export interface BubbleTranslation {
  id: number
  x: number
  y: number
  width: number
  height: number
  original: string
  translated: string
  shape: 'ellipse' | 'rectangle' | 'jagged'
  textDirection: 'vertical' | 'horizontal'
}

export interface TranslationResult {
  bubbles: BubbleTranslation[]
  imageWidth: number
  imageHeight: number
}

const SYSTEM_PROMPT = `あなたは日本語漫画の直訳専門家です。
画像内の吹き出し(speech bubble)内のセリフを韓国語へ直訳します。

翻訳ルール:
1. 直訳必須 — 原文の語順・ニュアンス・語調をそのまま維持
2. 意訳・自然化・口語化は禁止
3. 翻訳対象: 楕円形・四角形・ギザギザ型の吹き出し内セリフのみ
4. 翻訳禁止: 擬音語・効果音・背景の活字・タイポグラフィ
5. textDirection: 縦書きなら"vertical"、横書きなら"horizontal"
6. 座標: 吹き出し全体の外枠bounding box (しっぽ含む)
7. 回答はJSON形式のみ (マークダウン不可)

직역 예시:
- "来たぞ!!" → "왔다!!"
- "この前の様にはいかんぞカトンボめ!!" → "이전처럼은 두지 않겠다, 잠자리 녀석!!"
- "やめろ" → "그만해"
- "貴様！" → "이놈!"
- "なぜだ…" → "왜냐…"`

const USER_PROMPT = `이 만화 페이지에서 吹き出し(대화 버블) 안의 일본어 대사만 한국어로 직역하세요.

반드시 이 JSON만 반환:
{
  "bubbles": [
    {
      "id": 번호,
      "cx": 吹き出し_중심_X (이미지 가로 대비 비율 0.0~1.0),
      "cy": 吹き出し_중심_Y (이미지 세로 대비 비율 0.0~1.0),
      "width":  吹き出し_가로 크기 비율 0.0~1.0,
      "height": 吹き出し_세로 크기 비율 0.0~1.0,
      "original": "원문 일본어",
      "translated": "직역 한국어",
      "shape": "ellipse | rectangle | jagged",
      "textDirection": "vertical | horizontal"
    }
  ],
  "imageWidth": 1,
  "imageHeight": 1
}

★ cx,cy는 버블의 시각적 중심점 (top-left가 아님!)
★ 모든 값은 0.0~1.0 비율 (픽셀 아님)
예) 이미지 정중앙 버블: cx=0.5, cy=0.5

- 효과음·배경 타이포에는 bubble 만들지 않음
- textDirection: 縦書き="vertical", 横書き="horizontal"`

export async function translatePage(imageBase64: string, apiKey: string): Promise<TranslationResult> {
  const client = new Anthropic({ apiKey })

  const mediaTypeMatch = imageBase64.match(/^data:image\/(\w+);base64,/)
  const mediaType = mediaTypeMatch
    ? `image/${mediaTypeMatch[1]}` as 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif'
    : 'image/jpeg'
  const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, '')

  const response = await client.messages.create({
    model: 'claude-sonnet-4-5',   // haiku → sonnet: 번역 품질 향상
    max_tokens: 4096,
    temperature: 0,
    system: SYSTEM_PROMPT,
    messages: [
      {
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: mediaType, data: base64Data } },
          { type: 'text', text: USER_PROMPT }
        ]
      }
    ]
  })

  const text = response.content[0].type === 'text' ? response.content[0].text : ''
  const jsonMatch = text.match(/\{[\s\S]*\}/)
  if (!jsonMatch) return { bubbles: [], imageWidth: 0, imageHeight: 0 }

  try {
    const result = JSON.parse(jsonMatch[0]) as TranslationResult
    // textDirection 기본값 보완
    result.bubbles = result.bubbles.map(b => ({
      ...b,
      textDirection: b.textDirection ?? 'vertical'
    }))
    return result
  } catch {
    return { bubbles: [], imageWidth: 0, imageHeight: 0 }
  }
}

export type FrameCategory = 'classic' | 'computer' | 'christmas' | 'chaos'

export interface PhotoSlot {
  x: number
  y: number
  width: number
  height: number
}

export interface FrameDefinition {
  id: string
  category: FrameCategory
  name: string
  englishName: string
  description: string
  color: string
  textColor: string
  /** A 1200 × 1800 transparent PNG, with cutouts matching slots. */
  overlay: string
  /** Placement order: top left, top right, bottom left, bottom right. */
  slots: PhotoSlot[]
}

export const PHOTO_SLOTS: PhotoSlot[] = [
  { x: 64, y: 150, width: 516, height: 670 },
  { x: 620, y: 150, width: 516, height: 670 },
  { x: 64, y: 850, width: 516, height: 670 },
  { x: 620, y: 850, width: 516, height: 670 },
]

export const FRAME_CATEGORIES: { id: FrameCategory; name: string; englishName: string }[] = [
  { id: 'classic', name: '클래식', englishName: 'THE CLASSIC' },
  { id: 'computer', name: '레트로 컴퓨터', englishName: 'HELLO, WORLD!' },
  { id: 'christmas', name: '크리스마스', englishName: 'MERRY & BRIGHT' },
  { id: 'chaos', name: '와글와글', englishName: 'WEIRD IS GOOD' },
]

const makeFrame = (
  id: string,
  category: FrameCategory,
  name: string,
  englishName: string,
  description: string,
  color: string,
  textColor: string,
): FrameDefinition => ({
  id, category, name, englishName, description, color, textColor,
  overlay: `/frames/${id}.png`,
  slots: PHOTO_SLOTS.map((slot) => ({ ...slot })),
})

/** Add a PNG and one entry here to register another frame. Coordinates can differ per entry. */
export const FRAMES: FrameDefinition[] = [
  makeFrame('classic-black', 'classic', '블랙', 'THE CLASSIC', '사진에 집중하는 가장 깔끔한 네 컷.', '#171b25', '#ffffff'),
  makeFrame('classic-gray', 'classic', '그레이', 'THE CLASSIC', '사진에 집중하는 가장 깔끔한 네 컷.', '#a7aab4', '#141f48'),
  makeFrame('classic-white', 'classic', '화이트', 'THE CLASSIC', '사진에 집중하는 가장 깔끔한 네 컷.', '#ffffff', '#141f48'),
  makeFrame('classic-blue', 'classic', '블루', 'THE CLASSIC', '사진에 집중하는 가장 깔끔한 네 컷.', '#1947cf', '#ffffff'),
  makeFrame('classic-pink', 'classic', '핑크', 'THE CLASSIC', '사진에 집중하는 가장 깔끔한 네 컷.', '#f4b9d1', '#582b50'),
  makeFrame('computer', 'computer', '레트로 컴퓨터', 'HELLO, WORLD!', '추억을 저장하는 우리의 작은 윈도우.', '#c9e1ff', '#142451'),
  makeFrame('christmas', 'christmas', '크리스마스', 'MERRY & BRIGHT', '반짝이는 겨울, 함께라서 더 따뜻하게.', '#154d3d', '#fff7df'),
  makeFrame('chaos', 'chaos', '와글와글', 'WEIRD IS GOOD', '이상해도 좋아! 오늘의 텐션 그대로.', '#c7ff48', '#30185c'),
]

export const getFrame = (id: string): FrameDefinition =>
  FRAMES.find((frame) => frame.id === id) ?? FRAMES.find((frame) => frame.id === 'classic-blue')!

/**
 * Electron 主进程与 Vite 渲染层共用同一份语言定义。这里只放纯函数与数据，
 * 不能访问 window 或 Electron API，方便在 Node 中直接检查翻译表。
 * 每条文案按下面的固定顺序排列，缺一列或多一列都会在编译时报错。
 */
export const languages = ['zh', 'ja', 'en', 'ko', 'es', 'ru'] as const
export type Language = typeof languages[number]
export type TextRow = readonly [zh: string, ja: string, en: string, ko: string, es: string, ru: string]
export type Messages = Record<string, TextRow>

export const languageNames: Record<Language, string> = {
  zh: '简体中文', ja: '日本語', en: 'English', ko: '한국어', es: 'Español', ru: 'Русский',
}

export function isLanguage(code: unknown): code is Language {
  return languages.some(language => language === code)
}

/** 用户的明确选择优先。系统可能返回 ja-JP、es_419 或 zh-Hans-CN 等区域标签，
 * 逐一匹配首段，保留系统偏好顺序。没有匹配的语言时使用英语。
 */
export function preferredLanguage(saved: unknown, system: readonly string[]): Language {
  if (isLanguage(saved)) return saved
  for (const tag of system) {
    const code = tag.trim().toLowerCase().split(/[-_]/, 1)[0]
    if (isLanguage(code)) return code
  }
  return 'en'
}

/** 不同语言可以自由调整占位符顺序。通过回调替换一次，避免文件名中的 $&、
 * 花括号等字符被当作替换语法。含用户数据的结果只应传给文本或属性 API。
 */
export function translate(language: Language, row: TextRow, params?: Record<string, string | number>): string {
  const text = row[languages.indexOf(language)]
  if (!params) return text
  return text.replace(/\{(\w+)\}/g, (token: string, name: string) =>
    Object.hasOwn(params, name) ? String(params[name]) : token)
}

export const common = {
  showcase: ['展示模式', 'ショーケース', 'Showcase', '쇼케이스', 'Exhibición', 'Демонстрация'],
  board: ['参考板', '資料ボード', 'Reference board', '레퍼런스 보드', 'Tablero de referencias', 'Доска референсов'],
  assets: ['模型资产', 'モデル素材', 'Model library', '모델 라이브러리', 'Biblioteca de modelos', 'Библиотека моделей'],
  example: ['探险箱 · 示例', '探検ケース · サンプル', 'Expedition case · Sample', '탐험용 케이스 · 예시', 'Maletín de expedición · Ejemplo', 'Экспедиционный кейс · Пример'],
  raven: ['乌鸦 · 示例', 'ワタリガラス · サンプル', 'Raven · Sample', '큰까마귀 · 예시', 'Cuervo · Ejemplo', 'Ворон · Пример'],
  spear: ['长矛 · 示例', '投げ槍 · サンプル', 'Spear · Sample', '투창 · 예시', 'Lanza · Ejemplo', 'Копьё · Пример'],
  language: ['语言', '言語', 'Language', '언어', 'Idioma', 'Язык'],
  temporary: [
    '无法保存偏好，当前选择仅在本次运行中生效',
    '設定を保存できません。今回のみ適用されます。',
    'Could not save your preference. It will apply only for this session.',
    '설정을 저장할 수 없어 이번 실행에만 적용됩니다.',
    'No se pudo guardar la preferencia. Solo se aplicará durante esta sesión.',
    'Не удалось сохранить настройку. Выбор действует только в этом сеансе.',
  ],
} satisfies Messages

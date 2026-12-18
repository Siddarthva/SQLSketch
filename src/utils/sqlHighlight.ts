import type { Dialect, ThemeMode } from '@/core/types/schema'

interface HighlighterLike {
  codeToHtml: (code: string, options: { lang: string; theme: string }) => string
  codeToTokens: (
    code: string,
    options: { lang: string; theme: string },
  ) => { tokens: Array<Array<{ content: string; color?: string }>> }
}

let cachedHighlighterPromise: Promise<HighlighterLike> | null = null

async function getHighlighter(): Promise<HighlighterLike> {
  if (!cachedHighlighterPromise) {
    cachedHighlighterPromise = (async () => {
      const [
        { createHighlighterCore },
        { createJavaScriptRegexEngine },
        sqlLang,
        githubDark,
        githubLight,
      ] = await Promise.all([
        import('shiki/core'),
        import('shiki/engine/javascript'),
        import('shiki/langs/sql.mjs'),
        import('shiki/themes/github-dark.mjs'),
        import('shiki/themes/github-light.mjs'),
      ])
      return (await createHighlighterCore({
        themes: [githubDark.default, githubLight.default],
        langs: [sqlLang.default],
        engine: createJavaScriptRegexEngine(),
      })) as unknown as HighlighterLike
    })()
  }
  return cachedHighlighterPromise
}

export async function formatSqlCode(sql: string, dialect: Dialect): Promise<string> {
  if (!sql.trim()) return sql
  try {
    const { format } = await import('sql-formatter')
    const language =
      dialect === 'postgresql' ? 'postgresql' : dialect === 'mysql' ? 'mysql' : 'sqlite'
    const lines = sql.split('\n')
    const hasMeta = lines.some((l) => l.trim().startsWith('\\c '))
    if (hasMeta) {
      return sql
    }
    return format(sql, { language, tabWidth: 2, keywordCase: 'upper' })
  } catch {
    return sql
  }
}

export async function highlightSqlToHtml(sql: string, theme: ThemeMode): Promise<string> {
  const highlighter = await getHighlighter()
  return highlighter.codeToHtml(sql, {
    lang: 'sql',
    theme: theme === 'dark' ? 'github-dark' : 'github-light',
  })
}

export interface HighlightedSqlToken {
  text: string
  color?: string
}

export async function highlightSqlTokenLines(
  sql: string,
  theme: ThemeMode,
): Promise<HighlightedSqlToken[][]> {
  const highlighter = await getHighlighter()
  const result = highlighter.codeToTokens(sql, {
    lang: 'sql',
    theme: theme === 'dark' ? 'github-dark' : 'github-light',
  })
  return result.tokens.map((lineTokens) =>
    lineTokens.map((tok) => ({ text: tok.content, color: tok.color })),
  )
}

import { describe, expect, it } from 'vitest'
import { parseColumnShorthand } from '@/core/columnShorthand'

describe('parseColumnShorthand', () => {
  it('parses name, parameterized type, and multiple flags', () => {
    expect(parseColumnShorthand('email varchar(255) unique not null')).toEqual({
      name: 'email',
      dataType: 'VARCHAR(255)',
      isPrimaryKey: false,
      isUnique: true,
      isNullable: false,
      isAutoIncrement: false,
      isIndexed: false,
    })

    expect(parseColumnShorthand('id bigint pk ai')).toEqual({
      name: 'id',
      dataType: 'BIGINT',
      isPrimaryKey: true,
      isUnique: false,
      isNullable: false,
      isAutoIncrement: true,
      isIndexed: false,
    })

    expect(parseColumnShorthand('price decimal(10, 2) nn idx')).toEqual({
      name: 'price',
      dataType: 'DECIMAL(10,2)',
      isPrimaryKey: false,
      isUnique: false,
      isNullable: false,
      isAutoIncrement: false,
      isIndexed: true,
    })
  })

  it('locks PK to NOT NULL even when nullable token is passed', () => {
    const parsed = parseColumnShorthand('user_id uuid pk null')
    expect(parsed?.isPrimaryKey).toBe(true)
    expect(parsed?.isNullable).toBe(false)
  })

  it('falls back cleanly to name only on unknown tokens or plain name', () => {
    expect(parseColumnShorthand('display_name')?.name).toBe('display_name')
    expect(parseColumnShorthand('foobar mystery token')).toEqual({
      name: 'foobar_mystery_token',
      dataType: 'VARCHAR(120)',
      isPrimaryKey: false,
      isUnique: false,
      isNullable: true,
      isAutoIncrement: false,
      isIndexed: false,
    })
    expect(parseColumnShorthand('   ')).toBeNull()
  })
})

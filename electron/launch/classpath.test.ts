import { describe, expect, it } from 'vitest'
import { substituteArgs } from './classpath'

describe('substituteArgs', () => {
  it('keeps spaced paths as a single argument', () => {
    const args = substituteArgs(
      '--gameDir ${game_directory} --assetsDir ${assets_root} --userType legacy',
      {
        game_directory: '/Users/luke/Library/Application Support/TurboLauncher/minecraft',
        assets_root: '/Users/luke/Library/Application Support/TurboLauncher/minecraft/assets',
      },
    )
    expect(args).toEqual([
      '--gameDir',
      '/Users/luke/Library/Application Support/TurboLauncher/minecraft',
      '--assetsDir',
      '/Users/luke/Library/Application Support/TurboLauncher/minecraft/assets',
      '--userType',
      'legacy',
    ])
  })
})

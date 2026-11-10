import { describe, expect, it } from 'vitest'
import { forgeMavenPath, FORGE_VERSION, FORGE_VERSION_ID } from './forge'

describe('forgeMavenPath', () => {
  it('maps forge coordinates', () => {
    expect(forgeMavenPath(`net.minecraftforge:forge:${FORGE_VERSION}`)).toContain(
      `forge/${FORGE_VERSION}/forge-${FORGE_VERSION}.jar`,
    )
  })

  it('handles classifiers', () => {
    expect(forgeMavenPath('net.minecraft:launchwrapper:1.12')).toBe(
      'net/minecraft/launchwrapper/1.12/launchwrapper-1.12.jar',
    )
  })
})

describe('forge constants', () => {
  it('targets 1.8.9-11.15.1.2318', () => {
    expect(FORGE_VERSION).toBe('1.8.9-11.15.1.2318-1.8.9')
    expect(FORGE_VERSION_ID).toContain('forge')
  })
})

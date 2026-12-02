import { NitroModules } from 'nitro-core'
import type { ReactNode } from 'react'

type Body = () => void | Promise<void>

interface TestCase {
  title: string
  body: Body
  timeout: number
  skipped: string | undefined
}

interface Hook {
  body: Body
  timeout: number
}

interface Suite {
  title: string
  parent: Suite | undefined
  suites: Suite[]
  tests: TestCase[]
  beforeAll: Hook[]
  afterAll: Hook[]
}

export interface TestResult {
  suite: string
  title: string
  status: 'passed' | 'failed' | 'skipped'
  message: string | undefined
  ms: number
}

export interface Summary {
  total: number
  passed: number
  failed: number
  skipped: number
}

const TEST_TIMEOUT_MS = 180_000

function createSuite(title: string, parent: Suite | undefined): Suite {
  return { title: title, parent: parent, suites: [], tests: [], beforeAll: [], afterAll: [] }
}

const root = createSuite('', undefined)
let current = root

export function describe(title: string, body: () => void): void {
  const suite = createSuite(title, current)
  current.suites.push(suite)
  const previous = current
  current = suite
  try {
    body()
  } finally {
    current = previous
  }
}

export function test(title: string, body: Body, timeout = TEST_TIMEOUT_MS): void {
  current.tests.push({ title: title, body: body, timeout: timeout, skipped: undefined })
}

test.skip = (title: string, reason: string, _body?: Body): void => {
  current.tests.push({ title: title, body: () => {}, timeout: TEST_TIMEOUT_MS, skipped: reason })
}

export const it = test

export function debugTest(title: string, body: Body): void {
  if (NitroModules.buildType === 'debug') test(title, body)
  else test.skip(title, 'relies on a check nitro-core only makes in Debug builds')
}

export function beforeAll(body: Body, timeout = TEST_TIMEOUT_MS): void {
  current.beforeAll.push({ body: body, timeout: timeout })
}

export function afterAll(body: Body, timeout = TEST_TIMEOUT_MS): void {
  current.afterAll.push({ body: body, timeout: timeout })
}

function describeValue(value: unknown): string {
  if (typeof value === 'string') return JSON.stringify(value.length > 120 ? `${value.slice(0, 120)}...` : value)
  if (typeof value === 'number' || typeof value === 'boolean' || value == null) return String(value)
  if (value instanceof Error) return `Error(${value.message})`
  try {
    const text = JSON.stringify(value)
    return text.length > 160 ? `${text.slice(0, 160)}...` : text
  } catch {
    return Object.prototype.toString.call(value)
  }
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a == null || b == null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const keysA = Object.keys(a)
  const keysB = Object.keys(b)
  if (keysA.length !== keysB.length) return false
  const recordA: Record<string, unknown> = { ...a }
  const recordB: Record<string, unknown> = { ...b }
  return keysA.every((key) => key in recordB && deepEqual(recordA[key], recordB[key]))
}

function matchesError(error: unknown, expected: RegExp | string | undefined): boolean {
  if (expected === undefined) return true
  const message = error instanceof Error ? error.message : String(error)
  return typeof expected === 'string' ? message.includes(expected) : expected.test(message)
}

class Expectation {
  constructor(
    private readonly actual: unknown,
    private readonly negated: boolean,
  ) {}

  get not(): Expectation {
    return new Expectation(this.actual, !this.negated)
  }

  get rejects(): AsyncExpectation {
    return new AsyncExpectation(this.actual)
  }

  private check(pass: boolean, description: string): void {
    if (pass === this.negated) {
      const prefix = this.negated ? 'not ' : ''
      throw new Error(`expected ${describeValue(this.actual)} ${prefix}${description}`)
    }
  }

  private number(): number {
    if (typeof this.actual !== 'number') throw new Error(`expected a number, got ${describeValue(this.actual)}`)
    return this.actual
  }

  toBe(expected: unknown): void {
    this.check(Object.is(this.actual, expected), `to be ${describeValue(expected)}`)
  }

  toEqual(expected: unknown): void {
    this.check(deepEqual(this.actual, expected), `to equal ${describeValue(expected)}`)
  }

  toBeTruthy(): void {
    this.check(Boolean(this.actual), 'to be truthy')
  }

  toBeFalsy(): void {
    this.check(!this.actual, 'to be falsy')
  }

  toBeGreaterThan(expected: number): void {
    this.check(this.number() > expected, `to be greater than ${expected}`)
  }

  toBeGreaterThanOrEqual(expected: number): void {
    this.check(this.number() >= expected, `to be at least ${expected}`)
  }

  toBeLessThan(expected: number): void {
    this.check(this.number() < expected, `to be less than ${expected}`)
  }

  toBeLessThanOrEqual(expected: number): void {
    this.check(this.number() <= expected, `to be at most ${expected}`)
  }

  toBeCloseTo(expected: number, digits = 2): void {
    const tolerance = 10 ** -digits / 2
    this.check(Math.abs(this.number() - expected) < tolerance, `to be close to ${expected} (${digits} digits)`)
  }

  toContain(expected: unknown): void {
    const actual = this.actual
    let pass = false
    if (typeof actual === 'string') pass = typeof expected === 'string' && actual.includes(expected)
    else if (Array.isArray(actual)) pass = actual.includes(expected)
    this.check(pass, `to contain ${describeValue(expected)}`)
  }

  toThrow(expected?: RegExp | string): void {
    const actual = this.actual
    if (typeof actual !== 'function') throw new Error('toThrow needs a function')
    let thrown: unknown
    let didThrow = false
    try {
      actual()
    } catch (error) {
      didThrow = true
      thrown = error
    }
    if (this.negated) {
      if (didThrow) throw new Error(`expected no throw, got ${describeValue(thrown)}`)
      return
    }
    if (!didThrow) throw new Error('expected the function to throw')
    if (!matchesError(thrown, expected)) {
      throw new Error(`expected the error to match ${String(expected)}, got ${describeValue(thrown)}`)
    }
  }
}

class AsyncExpectation {
  constructor(private readonly actual: unknown) {}

  async toThrow(expected?: RegExp | string): Promise<void> {
    let thrown: unknown
    let didThrow = false
    try {
      await this.actual
    } catch (error) {
      didThrow = true
      thrown = error
    }
    if (!didThrow) throw new Error('expected the promise to reject')
    if (!matchesError(thrown, expected)) {
      throw new Error(`expected the rejection to match ${String(expected)}, got ${describeValue(thrown)}`)
    }
  }
}

export function expect(actual: unknown): Expectation {
  return new Expectation(actual, false)
}

type Mount = (element: ReactNode) => Promise<void>
let mount: Mount | undefined

export function setMount(next: Mount | undefined): void {
  mount = next
}

export async function render(element: ReactNode): Promise<void> {
  if (mount === undefined) throw new Error('render: the app shell is not mounted')
  await mount(element)
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(() => resolve(), ms))

export async function waitFor(check: () => void | Promise<void>, options: { timeout?: number; interval?: number } = {}): Promise<void> {
  const timeout = options.timeout ?? 1000
  const interval = options.interval ?? 50
  const started = Date.now()
  for (;;) {
    try {
      await check()
      return
    } catch (error) {
      if (Date.now() - started > timeout) throw error
      await sleep(interval)
    }
  }
}

function suitePath(suite: Suite): string {
  const titles: string[] = []
  for (let at: Suite | undefined = suite; at !== undefined; at = at.parent) {
    if (at.title !== '') titles.unshift(at.title)
  }
  return titles.join(' > ')
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

async function withTimeout(body: Body, limit: number): Promise<void> {
  let timer: number | undefined
  const timeout = new Promise<void>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out after ${limit} ms`)), limit)
  })
  try {
    await Promise.race([Promise.resolve().then(body), timeout])
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

async function runSuite(suite: Suite, onResult: (result: TestResult) => void): Promise<void> {
  const path = suitePath(suite)
  let setupError: string | undefined
  for (const hook of suite.beforeAll) {
    try {
      await withTimeout(hook.body, hook.timeout)
    } catch (error) {
      setupError = `beforeAll: ${messageOf(error)}`
    }
  }
  for (const item of suite.tests) {
    if (item.skipped !== undefined) {
      onResult({ suite: path, title: item.title, status: 'skipped', message: item.skipped, ms: 0 })
      continue
    }
    const started = Date.now()
    let message = setupError
    if (message === undefined) {
      try {
        await withTimeout(item.body, item.timeout)
      } catch (error) {
        message = messageOf(error)
      }
    }
    try {
      await render(null)
    } catch (error) {
      message ??= `cleanup: ${messageOf(error)}`
    }
    const status = message === undefined ? 'passed' : 'failed'
    onResult({ suite: path, title: item.title, status: status, message: message, ms: Date.now() - started })
  }
  for (const child of suite.suites) await runSuite(child, onResult)
  for (const hook of suite.afterAll) {
    try {
      await withTimeout(hook.body, hook.timeout)
    } catch (error) {
      onResult({ suite: path, title: 'afterAll', status: 'failed', message: messageOf(error), ms: 0 })
    }
  }
}

export async function runAll(onResult: (result: TestResult) => void): Promise<Summary> {
  const summary: Summary = { total: 0, passed: 0, failed: 0, skipped: 0 }
  await runSuite(root, (result) => {
    summary.total += 1
    summary[result.status] += 1
    onResult(result)
  })
  return summary
}

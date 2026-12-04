/* Copyright (c) 2022 Richard Rodger and other contributors, MIT License */

const { describe, test } = require('node:test')
const assert = require('node:assert/strict')

const Seneca = require('seneca')
const Entity = require('../')

// The validator Seneca uses: shape on Seneca 4, Gubu on Seneca 3.
const Valid = Seneca.valid

describe('valid', function () {
  test('happy', async function () {
    const seneca = Seneca()
      .test()
      .use(Entity, {
        ent: {
          '-/-/foo': {
            valid: () => ({
              a: Number,
            }),
          },
          '-/bar/foo': {
            valid: Valid({
              a: Number,
              b: { x: String },
            }),
          },
          '-/zed/-': {
            valid_json: JSON.parse(`{
            "c": "Boolean",
            "b": { "$$":"Open()", "x": "\\"X\\"" }
          }`),
          },
        },
      })

    const foo0 = await seneca.entity('foo').save$({ a: 1 })
    assert.equal(foo0.entity$, '-/-/foo')
    assert.partialDeepStrictEqual(foo0.data$(false), { a: 1 })

    try {
      await seneca.entity('foo').save$({ a: 'A' })
      assert.fail('expected an error')
    } catch (e) {
      // console.log(e)
      assert.deepEqual(e.props, [
        { path: 'a', what: 'type', type: 'number', value: 'A' },
      ])
    }

    try {
      await seneca.entity('foo').save$({ a: 1, c: true })
      assert.fail('expected an error')
    } catch (e) {
      // TODO: much better props entry needed for this error
      // assert.deepEqual(e.props, [...])
    }

    // TODO: need to validate id$ too!
    const foo3 = await seneca.entity('foo').save$({ id$: 'a3', a: 3 })
    assert.equal(foo3.entity$, '-/-/foo')
    assert.partialDeepStrictEqual(foo3.data$(false), { id: 'a3', a: 3 })

    const barfoo0 = await seneca
      .entity('bar/foo')
      .save$({ a: 1, b: { x: 'X' } })
    assert.equal(barfoo0.entity$, '-/bar/foo')
    assert.partialDeepStrictEqual(barfoo0.data$(false), { a: 1, b: { x: 'X' } })

    try {
      await seneca.entity('bar/foo').save$({ a: 'A', b: { x: 'X' } })
      assert.fail('expected an error')
    } catch (e) {
      assert.deepEqual(e.props, [
        { path: 'a', what: 'type', type: 'number', value: 'A' },
      ])
    }

    const zed0 = await seneca.entity('zed/qaz').save$({ c: true, b: {} })
    assert.equal(zed0.entity$, '-/zed/qaz')
    assert.partialDeepStrictEqual(zed0.data$(false), { c: true, b: { x: 'X' } })
  })

  test('shape-from-another-copy', async function () {
    // A shape built by another copy of shape or Gubu carries that copy's
    // marker, so Seneca's validator does not recognize it as a shape. It
    // must be used as it is, not wrapped again.
    const shape = Valid({ a: Number })
    const foreignShape = Object.assign((val, ctx) => shape(val, ctx), {
      shape: { shape$: Symbol('another-shape'), v$: '0.0.0' },
    })
    const foreignGubu = Object.assign((val, ctx) => shape(val, ctx), {
      gubu: { gubu$: Symbol('another-gubu'), v$: '0.0.0' },
    })

    const seneca = Seneca()
      .test()
      .use(Entity, {
        ent: {
          '-/-/foo': { valid: foreignShape },
          '-/-/qux': { valid: foreignGubu },
          '-/-/bar': { valid: () => Valid({ b: String }) },
        },
      })

    for (const name of ['foo', 'qux']) {
      const ent0 = await seneca.entity(name).save$({ a: 1 })
      assert.partialDeepStrictEqual(ent0.data$(false), { a: 1 })

      try {
        await seneca.entity(name).save$({ a: 'A' })
        assert.fail('expected an error')
      } catch (e) {
        assert.deepEqual(e.props, [
          { path: 'a', what: 'type', type: 'number', value: 'A' },
        ])
      }
    }

    // A factory function may return a shape.
    const bar0 = await seneca.entity('bar').save$({ b: 'B' })
    assert.partialDeepStrictEqual(bar0.data$(false), { b: 'B' })

    try {
      await seneca.entity('bar').save$({ b: 1 })
      assert.fail('expected an error')
    } catch (e) {
      assert.deepEqual(e.props, [
        { path: 'b', what: 'type', type: 'string', value: 1 },
      ])
    }

    await seneca.close()
  })

  test('foreign-builder-nodes', function () {
    // Builder nodes of the other library (Gubu nodes for shape, shape nodes
    // for Gubu) are not read by Seneca's validator, so the spec is refused
    // when the validation is built, instead of failing every save.
    const { buildValidation } = require('../dist/valid')
    const marker = null != Valid({}).shape ? 'gubu$' : 'shape$'
    const node = { $: { [marker]: Symbol(marker), v$: '0.0.0' }, t: 'number' }

    assert.throws(
      () =>
        buildValidation(
          { valid: Valid },
          {},
          { ent: { '-/-/foo': { valid: { a: { b: node } } } } },
        ),
      {
        message:
          /^Entity: -\/-\/foo: the valid option is built with (Gubu|shape) builders \(at a\.b\)/,
      },
    )

    // Prepared shapes are used as they are.
    const entity = {}
    buildValidation({ valid: Valid }, entity, {
      ent: { '-/-/foo': { valid: Valid({ a: Number }) } },
    })
    assert.equal(entity.canonRouter$.list().length, 1)
  })

  test('foreign-builder-nodes-fail-at-load', { timeout: 30000 }, function () {
    // The plugin definition throws the error found by preload, which is
    // fatal at startup (plugin_define_failed).
    const script = `
      const Seneca = require('seneca')
      const Entity = require(${JSON.stringify(require.resolve('..'))})
      const marker = null != Seneca.valid({}).shape ? 'gubu$' : 'shape$'
      const node = { $: { [marker]: Symbol(marker), v$: '0.0.0' }, t: 'number' }
      Seneca({ death_delay: 1, debug: { deprecation: false } })
        .use(Entity, { ent: { '-/-/foo': { valid: { a: node } } } })
    `
    const out = require('node:child_process').spawnSync(
      process.execPath,
      ['-e', script],
      { cwd: __dirname, encoding: 'utf8', timeout: 20000 },
    )
    assert.notEqual(out.status, 0)
    assert.match(
      out.stdout + out.stderr,
      /plugin_define_failed.*Entity: -\/-\/foo: the valid option is built with/,
    )
  })

  test('skip', async function () {
    const seneca = Seneca()
      .test()
      .use(Entity, {
        ent: {
          '-/-/foo': {
            valid_json: {
              $$: 'Open',
              a: 'Number',
            },
          },
        },
      })

    const foo0 = await seneca.entity('foo').save$({ a: 1, b: 2 })
    assert.equal(foo0.entity$, '-/-/foo')
    assert.partialDeepStrictEqual(foo0.data$(false), { a: 1, b: 2 })

    const foo0a = await seneca.entity('foo').load$(foo0.id)
    const foo0as = await foo0a.save$({ b: 22, skip$: ['a'] })
    assert.equal(foo0as.entity$, '-/-/foo')
    assert.partialDeepStrictEqual(foo0as.data$(false), { a: 1, b: 22 })
  })

  test('strict', async function () {
    const seneca = Seneca()
      .test()
      .use(Entity, {
        strict: true,
        ent: {
          '-/-/foo': {},
          '-/zed/bar': {
            valid_json: {
              a: 'Number',
            },
          },
        },
      })

    const foo0 = seneca.entity('foo')
    assert.equal(foo0.entity$, '-/-/foo')

    const bar0 = seneca.entity('zed/bar')
    assert.equal(bar0.entity$, '-/zed/bar')

    try {
      seneca.entity('notanentity')
      assert.fail('expected an error')
    } catch (e) {
      assert.match(e.message, /notanentity/)
    }

    const foo1 = await seneca.entity('foo').save$({ a: 1 })
    assert.partialDeepStrictEqual(foo1, { entity$: '-/-/foo', a: 1 })

    const bar1 = await seneca.entity('zed/bar').save$({ a: 2 })
    assert.partialDeepStrictEqual(bar1, { entity$: '-/zed/bar', a: 2 })

    try {
      await seneca.entity('zed/bar').save$({})
    } catch (e) {
      assert.deepEqual(e.props[0], {
        path: 'a',
        what: 'required',
        type: 'number',
        value: undefined,
      })
    }
  })

  test('method', async function () {
    const seneca = Seneca()
      .test()
      .use(Entity, {
        ent: {
          '-/-/foo': {},
          'qaz/zed/bar': {
            valid_json: {
              a: 'Number',
              x: 2,
            },
          },
          'wax/-/-': {
            valid_json: {
              b: 'Number',
            },
          },
        },
      })

    const not0 = seneca.entity('not')
    assert.equal(not0.valid$(), true)

    const not0shape = not0.valid$({ shape: true })
    assert.equal(not0shape, undefined)

    const foo0 = seneca.entity('foo')
    assert.equal(foo0.valid$(), true)

    const foo0shape = foo0.valid$({ shape: true })
    assert.equal(foo0shape, undefined)

    const nim0 = seneca.entity('nim')
    assert.equal(nim0.valid$(), true)

    const bar0 = seneca.entity('qaz/zed/bar').data$({ a: 1 })
    assert.equal(bar0.valid$(), true)
    assert.deepEqual(bar0.data$(false), { a: 1, x: 2 })

    assert.equal(
      bar0.valid$({ shape: true }).stringify(),
      '{"a":"Number","x":"2"}',
    )

    const wax0 = seneca.entity('wax/wex/wix').data$({ b: 3 })
    assert.equal(wax0.valid$(), true)
    assert.deepEqual(wax0.data$(false), { b: 3 })

    const bar1 = seneca.entity('qaz/zed/bar').data$({ a: 'A' })
    assert.equal(bar1.valid$(), false)
    assert.deepEqual(bar1.data$(false), { a: 'A' })

    try {
      bar1.valid$({ throws: true })
      assert.fail('expected an error')
    } catch (e) {
      // console.log(e)
      assert.deepEqual(e.props, [
        { path: 'a', what: 'type', type: 'number', value: 'A' },
      ])
    }

    const errs0 = bar1.valid$({ errors: true })
    // console.log(errs0)
    assert.partialDeepStrictEqual(errs0[0], {
      key: 'a',
      type: 'number',
      value: 'A',
      path: 'a',
      why: 'type',
      check: 'none',
      args: {},
      mark: 1050,
      text:
        'Validation failed for property "a" with string "A" because ' +
        'the string is not of type number.',
      use: {},
    })
  })
})

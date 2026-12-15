/* Copyright (c) 2010-2022 Richard Rodger and other contributors, MIT License */

// TODO: test for role:entity translates!

const { describe, test } = require('node:test')
const assert = require('node:assert/strict')

const Util = require('util')

const Seneca = require('seneca')
const Entity = require('../')
const Store = require('../dist/lib/store')

const StoreIntern = Store.Intern

// TODO: update when Seneca.util.Gex is available
// const GexModule = require('gex') || require('gex').default
const Gex = Seneca.util.Gex // || GexModule.Gex

const MemOps = require('./mem-ops.js')

function SenecaInstance() {
  const seneca = Seneca({
    default_plugins: {
      entity: false,
      'mem-store': false,
    },
    plugins: [Entity],
  }).test()

  return seneca
}

describe('entity', function () {
  test('happy-mem', function (t, fin) {
    const si = SenecaInstance()
    si.test(fin)

    const fooent = si.make$('foo')
    assert.ok(fooent.is$('foo'))
    assert.ok(!fooent.is$('bar'))

    fooent.data$({ a: 1, b: 2 }).save$(function (err, out) {
      assert.equal(err, null)
      assert.ok(out.id)
      assert.equal(out.a, 1)
      assert.equal(out.b, 2)

      si.close(fin)
    })
  })

  test('happy-mem-promise', async function () {
    const si = Seneca({ legacy: false }).use('..').test()

    const fooent = si.entity('foo')

    assert.ok(fooent.is$('foo'))
    assert.ok(!fooent.is$('bar'))

    const out = await fooent.data$({ a: 1, b: 2 }).save$()

    assert.ok(out.id)
    assert.equal(out.a, 1)
    assert.equal(out.b, 2)

    await si.close()
  })

  test('happy-mem-zone-base-name', function (t, fin) {
    const si = SenecaInstance()
    si.test(fin)

    const z0b0n0ent = si.make$('z0/b0/n0')
    assert.ok(z0b0n0ent.is$('z0/b0/n0'))
    assert.ok(!z0b0n0ent.is$('z0/b0/n1'))

    z0b0n0ent.data$({ a: 1, b: 2 }).save$(function (err, out) {
      assert.equal(err, null)
      assert.ok(out.id)
      assert.equal(out.a, 1)
      assert.equal(out.b, 2)

      si.close(fin)
    })
  })

  test('make', async function () {
    const si = Seneca({ legacy: false }).use('..').test()

    const f0 = si.entity('foo')
    const f1 = f0.make$({ x: 1, y1: 1 })
    const f2 = f0.make$({ x: 2, y2: 2 })
    const f3 = f1.make$({ x: 3, y3: 3 })

    // console.log(f0,f1,f2,f3)
    assert.deepEqual(f0.data$(false), {})
    assert.deepEqual(f1.data$(false), { x: 1, y1: 1 })
    assert.deepEqual(f2.data$(false), { x: 2, y2: 2 })
    assert.deepEqual(f3.data$(false), { x: 3, y3: 3 })

    await si.close()
  })

  test('entity-promise', async () => {
    const si = Seneca({ legacy: false }).use('..').test()

    const bar0 = si.entity('bar').data$({ a: 1 })
    assert.equal('' + bar0, '$-/-/bar;id=;{a:1}')

    const bar1 = si.entity('bar', { a: 2 })
    assert.equal('' + bar1, '$-/-/bar;id=;{a:2}')

    const bar2 = si.entity('bar')
    bar2.a = 3
    assert.equal('' + bar2, '$-/-/bar;id=;{a:3}')

    const bar10 = si.make('bar').data$({ a: 1 })
    assert.equal('' + bar10, '$-/-/bar;id=;{a:1}')

    const bar11 = si.make('bar', { a: 2 })
    assert.equal('' + bar11, '$-/-/bar;id=;{a:2}')

    const bar12 = si.make('bar')
    bar12.a = 3
    assert.equal('' + bar12, '$-/-/bar;id=;{a:3}')

    const foo0 = await si.entity('foo').data$({ a: 1 }).save$()

    const foo1 = await si.entity('foo').load$(foo0.id)
    assert.equal('' + foo0, '' + foo1)

    const foo2 = await si.entity('foo').data$({ a: 1 }).save$()
    let list = await si.entity('foo').list$({ a: 1 })
    assert.equal(list.length, 2)

    await foo0.remove$()
    list = await si.entity('foo').list$({ a: 1 })
    assert.equal(list.length, 1)

    const foo3 = list[0].clone$()
    foo3.a = 2
    await foo3.save$()

    const foo4 = await list[0].load$()
    assert.equal(foo4.a, 2)

    const zed0 = await si.entity('core/zed').data$({ z: 0 }).save$()
    const zed1 = await si.entity('core/zed').data$({ z: 1 }).save$()

    let zeds = await si.entity('core/zed').list$()
    assert.equal(zeds.length, 2)

    zeds = await si.entity('core/zed').list$([])
    assert.equal(zeds.length, 0)

    zeds = await si.entity('core/zed').list$([zed0.id])
    assert.equal(zeds.length, 1)

    zeds = await si.entity('core/zed').list$(zed0.id)
    assert.equal(zeds.length, 1)

    zeds = await si.entity('core/zed').list$([zed0.id, zed1.id])
    assert.equal(zeds.length, 2)

    zeds = await si.entity('core/zed').list$({ id: [zed0.id, zed1.id] })
    assert.equal(zeds.length, 2)

    await si.entity('core/zed').remove$({ z: 1 })
    zeds = await si.entity('core/zed').list$()
    assert.equal(zeds.length, 1)
  })

  test('tag-load', function (t, fin) {
    const s0 = Seneca()
      .test(fin)
      .use('../')
      .use('../')
      .use('../$a')
      .use('../$b')
    fin()
  })

  test('plain-messages', function (t, fin) {
    const s0 = Seneca().test(fin).use(Entity)

    s0.gate()
      .act(
        'sys:entity,cmd:save,base:b0,name:n0',
        { ent: { id$: 'e0', f0: 1 } },
        function (err, out) {
          assert.deepEqual(out.data$(), {
            entity$: { zone: undefined, base: 'b0', name: 'n0' },
            id: 'e0',
            f0: 1,
          })
        },
      )
      .act(
        'sys:entity,cmd:load,base:b0,name:n0',
        { id: 'e0' },
        function (err, out) {
          assert.deepEqual(out.data$(), {
            entity$: { zone: undefined, base: 'b0', name: 'n0' },
            id: 'e0',
            f0: 1,
          })
        },
      )
      .act(
        'sys:entity,cmd:load,base:b0,name:n0',
        { q: { id: 'e0' } },
        function (err, out) {
          assert.deepEqual(out.data$(), {
            entity$: { zone: undefined, base: 'b0', name: 'n0' },
            id: 'e0',
            f0: 1,
          })
        },
      )
      .act(
        'sys:entity,cmd:list,base:b0,name:n0',
        { id: 'e0' },
        function (err, out) {
          assert.deepEqual(out[0].data$(), {
            entity$: { zone: undefined, base: 'b0', name: 'n0' },
            id: 'e0',
            f0: 1,
          })
        },
      )

      // q wins over id
      .act(
        'sys:entity,cmd:list,base:b0,name:n0',
        { q: { id: 'e0' }, id: 'e0x' },
        function (err, out) {
          assert.deepEqual(out[0].data$(), {
            entity$: { zone: undefined, base: 'b0', name: 'n0' },
            id: 'e0',
            f0: 1,
          })
        },
      )
      .act('sys:entity,cmd:remove,base:b0,name:n0', { id: 'e0' })
      .act(
        'sys:entity,cmd:load,base:b0,name:n0',
        { id: 'e0' },
        function (err, out) {
          assert.ok(null == out)
        },
      )
      .act(
        'sys:entity,cmd:list,base:b0,name:n0',
        { q: { id: 'e0' } },
        function (err, out) {
          assert.equal(out.length, 0)
        },
      )

      .ready(fin)
  })

  test('reify_entity_wrap_without_ent', function (t, fin) {
    const si = SenecaInstance()
    const w0 = StoreIntern.reify_entity_wrap(function (msg, reply) {
      assert.deepEqual(msg.q, {})
      assert.equal(msg.qent.entity$, 'z0/b0/n0')
      reply()
    })

    w0.call(si, { sys: 'entity', zone: 'z0', base: 'b0', name: 'n0' }, fin)
  })

  test('reify_entity_wrap_with_ent', function (t, fin) {
    const si = SenecaInstance()
    const w0 = StoreIntern.reify_entity_wrap(function (msg, reply) {
      assert.equal(msg.q, undefined)
      assert.equal(msg.qent, undefined)
      assert.equal(msg.ent.entity$, 'z0/b0/n0')
      reply()
    })

    w0.call(
      si,
      {
        sys: 'entity',
        zone: 'z0',
        base: 'b0',
        name: 'n0',
        cmd: 'save',
        ent: { f0: 1 },
      },
      fin,
    )
  })

  // The store reads the plugin tag from the fixed message properties of
  // the store's plugin delegate: fixedmsg on Seneca 4, falling back to the
  // deprecated alias fixedargs only when fixedmsg is absent (D6).
  function fakeStoreInstance(fixed) {
    const reads = []
    const added = []
    const instance = {
      add: (pattern) => added.push(pattern),
      die: (code) => {
        throw new Error(code)
      },
    }
    for (const name of Object.keys(fixed)) {
      Object.defineProperty(instance, name, {
        get() {
          reads.push(name)
          return fixed[name]
        },
      })
    }
    return { instance, reads, added }
  }

  function fakeStoreDef(name) {
    const cmd = function (msg, reply) {
      reply()
    }
    return {
      name,
      save: cmd,
      load: cmd,
      list: cmd,
      remove: cmd,
      close: cmd,
      native: cmd,
    }
  }

  test('store-init-tag-fixedmsg', function () {
    const store = Store.Store({ pattern_fix: { sys: 'entity' } })
    const { instance, reads, added } = fakeStoreInstance({
      fixedmsg: { plugin$: { name: 'fake-store', tag: 'm0' } },
      fixedargs: { plugin$: { name: 'fake-store', tag: 'a0' } },
    })

    const out = store.init(instance, {}, fakeStoreDef('fake-store'))
    assert.deepEqual(out, { tag: 'm0', desc: 'fake-store~m0~-/-/-' })

    // fixedargs is not read when fixedmsg is present, so the deprecated
    // alias does not warn.
    assert.deepEqual(reads, ['fixedmsg'])
    assert.equal(added.length, 6)
  })

  test('store-init-tag-fixedargs-fallback', function () {
    const store = Store.Store({ pattern_fix: { sys: 'entity' } })
    const { instance, reads } = fakeStoreInstance({
      fixedargs: { plugin$: { name: 'fake-store', tag: 'a1' } },
    })

    const out = store.init(instance, {}, fakeStoreDef('fake-store'))
    assert.deepEqual(out, { tag: 'a1', desc: 'fake-store~a1~-/-/-' })
    assert.deepEqual(reads, ['fixedargs'])
  })

  test('store-init-tag-generated', function (t, fin) {
    const store = Store.Store({ pattern_fix: { sys: 'entity' } })

    // No fixed properties, or an untagged plugin: the store numbers its
    // instances.
    const t0 = store.init(
      fakeStoreInstance({}).instance,
      {},
      fakeStoreDef('fake-store-t'),
    )
    const t1 = store.init(
      fakeStoreInstance({ fixedmsg: { plugin$: { tag: '-' } } }).instance,
      {},
      fakeStoreDef('fake-store-t'),
    )
    assert.deepEqual([t0.tag, t1.tag], [1, 2])

    // The callback form receives the tag and the description.
    store.init(
      fakeStoreInstance({ fixedmsg: { plugin$: { tag: 'c0' } } }).instance,
      { map: { 'z0/b0/n0': ['load'] } },
      fakeStoreDef('fake-store-t'),
      function (err, tag, desc) {
        assert.equal(err, null)
        assert.equal(tag, 'c0')
        assert.equal(desc, 'fake-store-t~c0~z0/b0/n0')
        fin()
      },
    )
  })

  test('store-init-tag-real-instance', async function () {
    // On the installed Seneca, whether its core exposes fixedmsg or only
    // fixedargs: a store plugin loaded with a tag gets that tag.
    const metas = []
    function tagstore(options) {
      const meta = this.export('entity/init')(
        this,
        options,
        fakeStoreDef('tagstore'),
      )
      metas.push(meta)
      return { name: 'tagstore', tag: meta.tag }
    }

    const si = Seneca({ legacy: false })
      .test()
      .use(Entity, { mem_store: false })
      .use({ name: 'tagstore', tag: 't0', define: tagstore })
      .use({ name: 'tagstore', define: tagstore })
    await si.ready()

    assert.deepEqual(
      metas.map((m) => m.desc),
      ['tagstore~t0~-/-/-', 'tagstore~1~-/-/-'],
    )
    assert.ok(si.has_plugin('tagstore', 't0'))
    await si.close()
  })

  test('generate_id', function (t, fin) {
    const si = SenecaInstance()
    const generate_id = si.export('entity/generate_id')

    assert.equal(generate_id(3).length, 3)
    assert.equal(generate_id({ length: 1 }).length, 1)
    assert.equal(generate_id(66).length, 66)

    // default length
    assert.equal(generate_id().length, 6)
    assert.equal(generate_id(0).length, 6)

    generate_id(null, function (n) {
      assert.equal(n.length, 6)
      fin()
    })
  })

  test('setid-mem', function (t, fin) {
    const si = SenecaInstance()
    const z0 = si.make('zed')
    z0.id$ = 0
    z0.z = 0
    z0.save$(function (e, z) {
      assert.equal(z.id, 0)
      assert.equal(z.z, 0)

      si.make('zed', { id$: 1, z: 1 }).save$(function (e, z) {
        assert.equal(z.id, 1)
        assert.equal(z.z, 1)

        si.make('zed')
          .data$({ id$: 2, z: 2 })
          .save$(function (e, z) {
            assert.equal(z.id, 2)
            assert.equal(z.z, 2)

            si.close(fin)
          })
      })
    })
  })

  // TODO: promisify in Seneca 4
  test('mem-ops', function (t, fin) {
    let si = SenecaInstance()
    MemOps(si)(fin)
  })

  test('parsecanon', function (t, fin) {
    const si = SenecaInstance()

    function def(v, d) {
      return v == null ? d : v
    }
    function fmt(cn) {
      return (
        def(cn.zone, '-') + '/' + def(cn.base, '-') + '/' + def(cn.name, '-')
      )
    }

    assert.equal(fmt(si.util.parsecanon('n1')), '-/-/n1')
    assert.equal(fmt(si.util.parsecanon('b1/n1')), '-/b1/n1')
    assert.equal(fmt(si.util.parsecanon('z1/b1/n1')), 'z1/b1/n1')

    assert.equal(fmt(si.util.parsecanon('-')), '-/-/-')
    assert.equal(fmt(si.util.parsecanon('-/-')), '-/-/-')
    assert.equal(fmt(si.util.parsecanon('-/-/-')), '-/-/-')
    assert.equal(fmt(si.util.parsecanon('0')), '-/-/0')
    assert.equal(fmt(si.util.parsecanon('0/0')), '-/0/0')
    assert.equal(fmt(si.util.parsecanon('0/0/0')), '0/0/0')

    assert.throws(() => si.util.parsecanon(''), { message: /entity canon/ })
    assert.throws(() => si.util.parsecanon('?'), { message: /entity canon/ })

    const foo = si.make$('foo')
    assert.equal(fmt(foo.canon$({ parse: 'a/b/c' })), 'a/b/c')
    si.close(fin)
  })

  test('load-callback', function (t, fin) {
    const si = SenecaInstance().test(fin)
    const foo = si.make$('foo')
    foo.load$(function (err, out) {
      assert.notEqual(this.seneca, undefined)
      assert.equal(err, null)
      assert.equal(out, null)
      fin()
    })
  })

  test('remove-callback', function (t, fin) {
    const si = SenecaInstance().test(fin)
    const foo = si.make$('foo')
    foo.remove$(function (err, out) {
      assert.notEqual(this.seneca, undefined)
      assert.equal(err, null)
      assert.equal(out, null)
      fin()
    })
  })

  test('save-callback', function (t, fin) {
    const si = SenecaInstance().test(fin)
    const foo = si.make$('foo')
    const out = foo.save$(function (err, fooS) {
      assert.notEqual(this.seneca, undefined)

      // TODO: fix mem-store - should be undefined
      assert.equal(err, null)
      assert.notEqual(fooS, undefined)
      fin()
    })

    assert.notEqual(out, undefined)
    assert.equal(out.id, undefined)
    assert.equal(out.entity$, '-/-/foo')
  })

  test('list-callback', function (t, fin) {
    const si = SenecaInstance().test(fin)
    const foo = si.make$('foo')
    foo.save$(function (err, fooS) {
      assert.notEqual(this.seneca, undefined)

      // TODO: fix mem-store - should be undefined
      assert.equal(err, null)
      assert.notEqual(fooS, undefined)

      foo.list$(function (err, list) {
        assert.notEqual(this.seneca, undefined)

        // TODO: fix mem-store - should be undefined
        assert.equal(err, null)
        assert.deepEqual(list[0].id, fooS.id)
        fin()
      })
    })
  })

  test('load-promise', async () => {
    const si = SenecaInstance().test()
    const foo = si.entity('foo')
    const out0 = await foo.load$()
    assert.equal(out0, null)

    const out0m = await foo.load$({ meta$: true })
    assert.equal(out0m.entity$, null)
    assert.notEqual(out0m.meta$, undefined)
    assert.match(out0m.meta$.action, /entity_load/)

    await new Promise((res, rej) => {
      const out1 = foo.load$(function (err, out2) {
        if (err) rej(err)
        assert.equal(err, null)
        assert.equal(out2, null)
        res()
      })

      // NOTE: cannot be a result of any kind (incl []) as sync
      assert.notEqual(out1, undefined)
      assert.equal(out1.id, undefined)
      assert.equal(out1.entity$, '-/-/foo')
    })
  })

  test('save-promise', async () => {
    const si = SenecaInstance().test()
    const foo = si.entity('foo')
    const out0 = await foo.save$()
    assert.notEqual(out0, undefined)
    assert.notEqual(out0.id, undefined)

    const out0m = await foo.save$({ meta$: true })
    assert.notEqual(out0m, undefined)
    assert.notEqual(out0m.id, undefined)
    assert.notEqual(out0m.meta$, undefined)
    assert.match(out0m.meta$.action, /entity_save/)

    await new Promise((res, rej) => {
      const out1 = foo.save$(function (err, out2) {
        if (err) rej(err)
        assert.equal(err, null)
        assert.notEqual(out2, undefined)
        assert.notEqual(out2.id, undefined)
        assert.equal(out2.entity$, '-/-/foo')
        res()
      })

      assert.notEqual(out1, undefined)
      // assert.equal(out1.id, undefined)
      assert.equal(out1.entity$, '-/-/foo')
    })
  })

  test('list-promise', async () => {
    const si = SenecaInstance().test()
    const foo = si.entity('foo')
    const out0 = await foo.list$()
    assert.deepEqual(out0, [])

    const out0m = await foo.list$({ meta$: true })
    assert.notEqual(out0m.meta$, undefined)
    assert.match(out0m.meta$.action, /entity_list/)
    assert.deepEqual(jj(out0m), [])

    await new Promise((res, rej) => {
      const out1 = foo.list$(function (err, out2) {
        if (err) rej(err)
        assert.equal(err, null)
        assert.deepEqual(out2, [])
        res()
      })

      // NOTE: cannot be a result of any kind (incl []) as sync
      assert.notEqual(out1, undefined)
      assert.ok(!Array.isArray(out1))
      assert.equal(out1.entity$, '-/-/foo')
    })
  })

  test('remove-promise', async () => {
    const si = SenecaInstance().test()
    const foo = si.entity('foo')
    const out0 = await foo.remove$()
    assert.equal(out0, null)

    const out0m = await foo.remove$({ meta$: true })
    assert.equal(out0m.entity$, null)
    assert.notEqual(out0m.meta$, undefined)
    assert.match(out0m.meta$.action, /entity_remove/)

    await new Promise((res, rej) => {
      const out1 = foo.remove$(function (err, out2) {
        if (err) rej(err)
        assert.equal(err, null)
        assert.equal(out2, null)
        res()
      })

      assert.notEqual(out1, undefined)
      assert.equal(out1.id, undefined)
      assert.equal(out1.entity$, '-/-/foo')
    })
  })

  test('fields-directive', function (t, fin) {
    const si = SenecaInstance()
    si.test(fin)
    si.make$('fdent', { a: 1, b: 2 }).save$(function (err, out0) {
      out0.load$({ id: out0.id, fields$: ['a'] }, function (err, out1) {
        assert.equal(out1.a, 1)
        assert.equal(out1.b, undefined)

        out0.list$({ id: out0.id, fields$: ['b'] }, function (err, list) {
          assert.equal(list[0].b, 2)
          assert.equal(list[0].a, undefined)

          fin()
        })
      })
    })
  })

  test('make', function (t, fin) {
    const si = SenecaInstance()
    const foo = si.make$('foo')
    assert.equal(foo.entity$, '-/-/foo')
    assert.equal(foo.canon$(), '-/-/foo')
    assert.equal(foo.canon$({ string: true }), '-/-/foo')
    assert.equal(foo.canon$({ string$: true }), '$-/-/foo')
    assert.equal('' + foo.canon$({ array: true }), ',,foo')
    assert.equal('' + foo.canon$({ array$: true }), ',,foo')
    assert.equal(
      Util.inspect(foo.canon$({ object: true })),
      "{ zone: undefined, base: undefined, name: 'foo' }",
    )
    assert.equal(
      Util.inspect(foo.canon$({ object$: true })),
      "{ 'zone$': undefined, 'base$': undefined, 'name$': 'foo' }",
    )
    assert.equal('' + foo.canon$({}), ',,foo')

    const b1_n1 = si.make$('b1/n1')
    assert.equal(b1_n1.entity$, '-/b1/n1')
    const z1_b1_n1 = si.make$('z1/b1/n1')
    assert.equal(z1_b1_n1.entity$, 'z1/b1/n1')

    let pe = si.make({ entity$: '-/-/a' })
    assert.equal(pe.canon$({ string: true }), '-/-/a')
    assert.equal(pe.entity$, '-/-/a')
    pe = si.make({ entity$: '-/b/a' })
    assert.equal(pe.entity$, '-/b/a')
    assert.equal(pe.canon$({ string: true }), '-/b/a')
    pe = si.make({ entity$: 'c/b/a' })
    assert.equal(pe.entity$, 'c/b/a')
    assert.equal(pe.canon$({ string: true }), 'c/b/a')

    pe = si.make({ entity$: { name: 'a' } })
    assert.equal(pe.canon$({ string: true }), '-/-/a')
    assert.equal(pe.entity$, '-/-/a')
    pe = si.make({ entity$: { base: 'b', name: 'a' } })
    assert.equal(pe.entity$, '-/b/a')
    assert.equal(pe.canon$({ string: true }), '-/b/a')
    pe = si.make({ entity$: { zone: 'c', base: 'b', name: 'a' } })
    assert.equal(pe.entity$, 'c/b/a')
    assert.equal(pe.canon$({ string: true }), 'c/b/a')

    let ap = si.make$('a', { x: 1 })
    assert.equal(ap.entity$, '-/-/a')
    ap = si.make$('b', 'a', { x: 1 })
    assert.equal(ap.entity$, '-/b/a')
    ap = si.make$('c', 'b', 'a', { x: 1 })
    assert.equal(ap.entity$, 'c/b/a')

    const esc1 = si.make$('esc', { x: 1, y_$: 2 })
    assert.equal(esc1.toString(), '$-/-/esc;id=;{x:1,y:2}')

    fin()
  })

  test('toString', function (t, fin) {
    const si = SenecaInstance()
    const f1 = si.make$('foo')
    f1.a = 1
    assert.equal('' + f1, '$-/-/foo;id=;{a:1}')

    const f2 = si.make$('foo')
    f2.a = 2
    f2.b = 3
    assert.equal('' + f2, '$-/-/foo;id=;{a:2,b:3}')

    const f3 = f1.make$({ c: 4 })
    f3.d = 5
    assert.equal('' + f3, '$-/-/foo;id=;{c:4,d:5}')
    fin()
  })

  test('isa', function (t, fin) {
    const si = SenecaInstance()
    const f1 = si.make$('foo')

    assert.ok(f1.canon$({ isa: 'foo' }))
    assert.ok(f1.canon$({ isa: [null, null, 'foo'] }))
    assert.ok(f1.canon$({ isa: { name: 'foo' } }))

    assert.ok(!f1.canon$({ isa: 'bar' }))
    assert.ok(!f1.canon$({ isa: [null, null, 'bar'] }))
    assert.ok(!f1.canon$({ isa: { name: 'bar' } }))

    const f2 = si.make$('boo/foo')

    assert.ok(f2.canon$({ isa: 'boo/foo' }))
    assert.ok(f2.canon$({ isa: [null, 'boo', 'foo'] }))
    assert.ok(f2.canon$({ isa: { base: 'boo', name: 'foo' } }))

    assert.ok(!f2.canon$({ isa: 'far/bar' }))
    assert.ok(!f2.canon$({ isa: [null, 'far', 'bar'] }))
    assert.ok(!f2.canon$({ isa: { base: 'far', name: 'bar' } }))

    const f3 = si.make$('zoo/boo/foo')

    assert.ok(f3.canon$({ isa: 'zoo/boo/foo' }))
    assert.ok(f3.canon$({ isa: ['zoo', 'boo', 'foo'] }))
    assert.ok(f3.canon$({ isa: { zone: 'zoo', base: 'boo', name: 'foo' } }))

    assert.ok(!f3.canon$({ isa: 'zar/far/bar' }))
    assert.ok(!f3.canon$({ isa: ['zar', 'far', 'bar'] }))
    assert.ok(!f3.canon$({ isa: { zone: 'zar', base: 'far', name: 'bar' } }))

    fin()
  })

  test('mem-store-import-export', async function () {
    let si = Seneca({ legacy: false }).use('..').test()

    // NOTE: zone is NOT saved! by design!
    let x1 = await si.entity('a', { x: 1 }).save$()
    let x2 = await si.entity('b', 'a', { x: 2 }).save$()
    let x3 = await si.entity('c', 'b', 'a', { x: 3 }).save$()

    let db = await si.post('role:mem-store,cmd:dump')
    let t = Gex(
      '{"undefined":{"a":{"*":{"entity$":"-/-/a","x":1,"id":"*"}}},"b":{"a":{"*":{"entity$":"-/b/a","x":2,"id":"*"},"*":{"entity$":"c/b/a","x":3,"id":"*"}}}}',
    ).on(JSON.stringify(db))
    assert.ok(t)

    let out = await si.post('role:mem-store,cmd:export')
    let si2 = SenecaInstance()

    await si2.post('role:mem-store,cmd:import', { json: out.json })
    db = await si2.post('role:mem-store,cmd:dump')
    assert.ok(
      Gex(
        '{"undefined":{"a":{"*":{"entity$":"-/-/a","x":1,"id":"*"}}},"b":{"a":{"*":{"entity$":"-/b/a","x":2,"id":"*"},"*":{"entity$":"c/b/a","x":3,"id":"*"}}}}',
      ).on(JSON.stringify(db)),
    )

    let nx1 = await si2.entity('a').load$({ x: 1 })
    assert.equal('' + nx1, '$-/-/a;id=' + x1.id + ';{x:1}')

    nx1 = await si2.entity('a').load$({ x: 1 })
    assert.equal('' + nx1, '$-/-/a;id=' + x1.id + ';{x:1}')

    let nx2 = await si2.entity('b', 'a').load$({ x: 2 })
    assert.equal('' + nx2, '$-/b/a;id=' + x2.id + ';{x:2}')

    let nx3 = await si2.entity('c', 'b', 'a').load$({ x: 3 })
    assert.equal('' + nx3, '$c/b/a;id=' + x3.id + ';{x:3}')

    await si2.close()
    await si.close()
  })

  test('close', function (t, fin) {
    const si = SenecaInstance()
    const tmp = { s0: 0, s1: 0, s2: 0 }

    function noopcb(args, cb) {
      cb()
    }

    si.use(function store0() {
      let store = si.export('entity/store')
      store.init(
        this,
        {},
        {
          save: noopcb,
          load: noopcb,
          list: noopcb,
          remove: noopcb,
          native: noopcb,
          close: function (args, cb) {
            tmp.s0++
            cb()
          },
        },
      )
    })

    si.use(function store1() {
      let store = si.export('entity/store')
      store.init(
        this,
        {},
        {
          save: noopcb,
          load: noopcb,
          list: noopcb,
          remove: noopcb,
          native: noopcb,
          nick: '11',
          close: function (args, cb) {
            tmp.s1++
            cb()
          },
        },
      )
    })

    si.use(function store2() {
      let store = si.export('entity/store')
      store.init(
        this,
        { map: { foo: '*' } },
        {
          save: noopcb,
          load: noopcb,
          list: noopcb,
          remove: noopcb,
          native: noopcb,
          nick: '22',
          close: function (args, cb) {
            tmp.s2++
            cb()
          },
        },
      )
    })

    si.close(function (err) {
      if (err) return fin(err)

      // close gets called on all of them
      // any store may have open db connections
      assert.equal(tmp.s0, 1)
      assert.equal(tmp.s1, 1)
      assert.equal(tmp.s2, 1)

      fin()
    })
  })

  test('entity.mapping', function (t, fin) {
    const si = SenecaInstance()
    // By package name: 'mem-store' finds an installed seneca-mem-store 9
    // first, which does not load on Seneca 4.
    si.use('@seneca/mem-store', { map: { '-/-/foo': '*' } })
    si.use('@seneca/mem-store', { map: { '-/-/bar': '*' } })

    si.ready(function () {
      const plugins = si.list_plugins()

      assert.ok(!plugins['mem-store$4'])
      assert.ok(plugins['mem-store$3'])
      assert.ok(plugins['mem-store$2'])
      assert.ok(plugins['mem-store$1'])
      assert.ok(!plugins['mem-store$0'])

      // TODO: need to be able to introspect store map

      fin()
    })
  })

  test('mem store disabled by user', function (t, fin) {
    const si = SenecaInstance()
    assert.ok(!si.has_plugin('seneca-mem-store'))
    assert.ok(!si.list_plugins()['seneca-mem-store'])

    fin()
  })

  test('exports', function (t, fin) {
    const si = SenecaInstance()
    const generate_id = si.export('entity/generate_id')

    const id0 = generate_id(6)
    assert.equal(id0.length, 6)
    fin()
  })

  test('make-passes-through', function (t, fin) {
    const si0 = Seneca().test(fin).use(Entity)

    const foo0 = si0.make('foo', { a: 1 })
    assert.partialDeepStrictEqual(foo0.data$(), { a: 1 })
    foo0.x$ = 2

    const foo1 = si0.make(foo0)
    assert.ok(foo0 === foo1)
    assert.partialDeepStrictEqual(foo1.data$(), { a: 1 })
    assert.equal(foo1.x$, 2)

    const foo1c = si0.make(foo0.data$())
    assert.ok(foo0 !== foo1c)
    assert.ok(foo1 !== foo1c)
    assert.partialDeepStrictEqual(foo1c.data$(), { a: 1 })
    assert.equal(foo1c.x$, undefined)

    const bar0 = si0.make('bar', { a: 1 })
    bar0.save$(function (err, bar0a) {
      assert.equal(bar0a.a, 1)
      bar0a.b = 2
      bar0a.save$(function (err, bar0b) {
        assert.equal(bar0b.a, 1)
        assert.equal(bar0b.b, 2)
        assert.deepEqual(bar0a.id, bar0b.id)
        fin()
      })
    })
  })

  test('id-handling', function (t, fin) {
    const si0 = Seneca().test(fin).use(Entity)

    const foo0 = si0.make('foo', { a: 0 })
    foo0.save$(function (err, foo0a) {
      // auto-generated
      assert.equal(foo0a.id.length, 6)

      const foo1 = si0.make('foo', { id$: 'qaz', a: 1 })
      foo1.save$(function (err, foo1a) {
        // manually specified
        assert.equal(foo1a.id.length, 3)

        const foo2 = si0.make('foo', { id: 'wsx', a: 2 })
        foo2.save$(function (err, foo2a) {
          assert.equal(foo2a.id.length, 3)

          fin()
        })
      })
    })
  })

  test('is-comparison', function (t, fin) {
    const si0 = Seneca().test(fin).use(Entity)

    const foo0 = si0.make('foo', { a: 0 })
    assert.ok(foo0.is$('foo'))
    assert.ok(foo0.is$(foo0.entity$))
    assert.ok(foo0.is$(foo0))
    assert.ok(foo0.is$(foo0.canon$()))

    const foo1 = si0.make('foo', { a: 1 })
    assert.ok(foo1.is$('foo'))
    assert.ok(foo1.is$(foo0.entity$))
    assert.ok(foo1.is$(foo0))
    assert.ok(foo1.is$(foo0.canon$()))

    const bar0 = si0.make('qaz/bar', { a: 0 })
    assert.ok(bar0.is$('qaz/bar'))
    assert.ok(bar0.is$(bar0.entity$))
    assert.ok(bar0.is$(bar0))
    assert.ok(bar0.is$(bar0.canon$()))

    const bar1 = si0.make('qaz/bar', { a: 1 })
    assert.ok(bar1.is$('qaz/bar'))
    assert.ok(bar1.is$(bar0.entity$))
    assert.ok(bar1.is$(bar0))
    assert.ok(bar1.is$(bar0.canon$()))

    const zed0 = si0.make('ned/qaz/zed', { a: 0 })
    assert.ok(zed0.is$('ned/qaz/zed'))
    assert.ok(zed0.is$(zed0.entity$))
    assert.ok(zed0.is$(zed0))
    assert.ok(zed0.is$(zed0.canon$()))

    const zed1 = si0.make('ned/qaz/zed', { a: 1 })
    assert.ok(zed1.is$('ned/qaz/zed'))
    assert.ok(zed1.is$(zed0.entity$))
    assert.ok(zed1.is$(zed0))
    assert.ok(zed1.is$(zed0.canon$()))

    fin()
  })

  test('deep-clone', function (t, fin) {
    const si0 = Seneca().test(fin).use(Entity)

    const foo0 = si0.make('foo', {
      a: 0,
      b: { c: 1, d: { e: [{ f: 1 }, { f: 2 }] } },
    })
    const foo1 = foo0.clone$()
    foo1.b.c = 2
    foo1.b.d.e[1].f = 22
    foo1.b.d.e.push({ f: 3 })

    assert.equal(foo0.a, 0)
    assert.equal(foo1.a, 0)
    assert.equal(foo0.b.c, 1)
    assert.equal(foo1.b.c, 2)
    assert.deepEqual(foo0.b.d.e, [{ f: 1 }, { f: 2 }])
    assert.deepEqual(foo1.b.d.e, [{ f: 1 }, { f: 22 }, { f: 3 }])

    const b0 = si0.make('bar').data$({ x: 1, custom$: { n: 2 } })
    assert.deepEqual({ ...b0.custom$ }, { n: 2 })
    assert.deepEqual(b0.data$(), {
      x: 1,
      entity$: { zone: undefined, base: undefined, name: 'bar' },
      custom$: { n: 2 },
    })

    const b1 = b0.clone$()
    assert.deepEqual({ ...b1.custom$ }, { n: 2 })
    assert.deepEqual(b1.data$(), {
      x: 1,
      entity$: { zone: undefined, base: undefined, name: 'bar' },
      custom$: { n: 2 },
    })

    fin()
  })

  test('entity-log-test', function (t, fin) {
    let tmp = []
    const si = Seneca({
      legacy: false,
      internal: {
        print: {
          log: (entry) => {
            tmp.push(entry)
          },
        },
      },
    })
      .use(Entity, { log: { active: true } })
      .test('print')

    si.ready(function () {
      tmp = []
      const fooent = si.make$('foo')
      fooent.log$('foo')

      // console.log(tmp)

      assert.ok(tmp[0].includes('make'))
      assert.ok(tmp[1].includes('foo'))

      fin()
    })
  })

  test('data-null-undef', function (t, fin) {
    const si = Seneca({ legacy: false }).test(fin).use(Entity)

    const foo = si.make$('foo')
    foo.a = 1
    foo.n = null
    foo.d = void 0

    // undefined is not present
    assert.deepEqual(foo.data$(false), {
      a: 1,
      n: null,
    })

    fin()
  })

  test('direct', async () => {
    const si = Seneca({ legacy: false }).test().use(Entity)

    let out = await si.post('sys:entity,cmd:save,name:foo,ent:{id$:a,x:1}')
    // out is an Entity: compare its own properties.
    assert.deepEqual({ ...out }, { id: 'a', x: 1, entity$: '-/-/foo' })
    assert.equal(out.toString(), '$-/-/foo;id=a;{x:1}')
    assert.equal('' + out, '$-/-/foo;id=a;{x:1}')
    assert.equal(
      Util.inspect(out),
      "Entity { 'entity$': '-/-/foo', x: 1, id: 'a' }",
    )
  })

  test('prior-entity-save', (t, fin) => {
    const si = Seneca({ legacy: false }).test(fin).use(Entity)

    si.make('foo')
      .data$({ x: 1 })
      .save$(function (err, foo) {
        assert.equal(err, null)
        assert.notEqual(foo.id, undefined)
        assert.equal(foo.x, 1)
        assert.equal(foo.entity$, '-/-/foo')

        si.add('sys:entity,cmd:save', function (msg, reply) {
          msg.ent.y = 2
          return this.prior(msg, reply)
        })

        si.make('foo')
          .data$({ x: 1 })
          .save$(function (err, foo) {
            assert.equal(err, null)
            assert.notEqual(foo.id, undefined)
            assert.equal(foo.x, 1)
            assert.equal(foo.y, 2)
            assert.equal(foo.entity$, '-/-/foo')

            async_prior(si)
          })
      })

    async function async_prior(si) {
      let bar = si.entity('bar').data$({ z: 3 })
      assert.equal(bar.id, undefined)
      assert.equal(bar.z, 3)
      assert.equal(bar.y, undefined)
      assert.equal(bar.entity$, '-/-/bar')

      let barS = await bar.save$()
      assert.notEqual(barS.id, undefined)
      assert.equal(barS.z, 3)
      assert.equal(barS.y, 2)
      assert.equal(barS.entity$, '-/-/bar')

      return fin()
    }
  })

  test('prior-entity-error-save', (t, fin) => {
    const si = Seneca({
      legacy: false,
      log: 'silent',
    }).use(Entity)

    let errCount = 0

    si.error((err) => {
      assert.ok(err.message.includes('save-fail'))
      errCount++
      if (3 === errCount) {
        return fin()
      }
    })

    si.ready(function () {
      si.add('sys:entity,cmd:save', function save_fail(msg, reply) {
        throw new Error('save-fail')
      })

      // errCount=1
      si.make('foo')
        .data$({ x: 1 })
        .save$(function (err, foo) {
          assert.ok(err.message.includes('save-fail'))

          // NOT: cannot throw - actions are async!!!
          // errCount=2
          si.make('foo').data$({ x: 2 }).save$()

          async_error(si)
        })
    })

    async function async_error(si) {
      try {
        await si.entity('bar').data$({ z: 3 }).save$()
        throw new Error('should-fail')
      } catch (e) {
        assert.ok(e.message.includes('save-fail'))
      }

      // NOTE: becomes like .make
      // errCount=3
      let out = si
        .entity('bar')
        .data$({ z: 3 })
        .save$(function (err, out) {
          assert.ok(err.message.includes('save-fail'))
        })

      assert.equal(out.id, undefined)
      assert.equal(out.entity$, '-/-/bar')
    }
  })

  test('custom-basic', function (t, fin) {
    let si0 = Seneca().test(fin).use(Entity)
    let foo0 = si0.make$('foo').data$({ a: 1, b: 2 })

    // No custom$ properties yet.
    assert.deepEqual(foo0.data$(), {
      a: 1,
      b: 2,
      entity$: { zone: undefined, base: undefined, name: 'foo' },
    })
    assert.deepEqual(foo0.data$(false), {
      a: 1,
      b: 2,
    })
    assert.deepEqual({ ...foo0.custom$ }, {})

    foo0.custom$.x = 99
    assert.equal(foo0.custom$.x, 99)
    assert.deepEqual(foo0.data$(), {
      a: 1,
      b: 2,
      entity$: { zone: undefined, base: undefined, name: 'foo' },
      custom$: { x: 99 },
    })
    assert.deepEqual(foo0.data$(false), {
      a: 1,
      b: 2,
    })
    assert.equal(JSON.stringify(foo0), '{"entity$":"-/-/foo","a":1,"b":2}')
    assert.deepEqual(Object.keys(foo0), ['entity$', 'a', 'b'])

    let y = { z: 88 }
    foo0.custom$({ y }) // NOTE: clones y
    assert.equal(foo0.custom$.x, 99)
    assert.deepEqual(foo0.custom$.y, { z: 88 })

    y.z = 77
    assert.equal(foo0.custom$.x, 99)
    assert.deepEqual(foo0.custom$.y, { z: 88 })

    assert.deepEqual(foo0.data$(), {
      a: 1,
      b: 2,
      entity$: { zone: undefined, base: undefined, name: 'foo' },
      custom$: { x: 99, y: { z: 88 } },
    })
    assert.deepEqual(foo0.data$(false), {
      a: 1,
      b: 2,
    })
    assert.equal(JSON.stringify(foo0), '{"entity$":"-/-/foo","a":1,"b":2}')
    assert.deepEqual(Object.keys(foo0), ['entity$', 'a', 'b'])

    let foo11 = si0.make$('foo').data$({ a: 11, b: 22 })

    // No custom$ properties yet.
    assert.deepEqual(foo11.data$(), {
      a: 11,
      b: 22,
      entity$: { zone: undefined, base: undefined, name: 'foo' },
    })

    fin()
  })

  test('custom-directive', function (t, fin) {
    let si0 = Seneca().test(fin).use(Entity)
    let tmp = { saves: { a: [], b: [] } }

    si0.ready(function () {
      // Define a prior operation driven by the entity custom$ directive
      si0.add('sys:entity,cmd:save', function save_what(msg, done) {
        let what = (msg.ent.custom$ && msg.ent.custom$.what) || 'a'
        tmp.saves[what].push(msg.ent.x)
        this.prior(msg, done)
      })

      // The save_what entity prior is not triggered as no ent.custom$
      si0
        .entity('foo')
        .data$({ x: 1 })
        .save$(function (err, foo1) {
          if (err) return done(err)

          // The save_what entity prior *is* triggered as ent.custom$ defined
          this.entity('foo')
            .data$({ x: 2, custom$: { what: 'b' } })
            .save$(function (err, foo2) {
              if (err) return done(err)

              // The entity custom$ directive does not survive beyond a
              // single operation.
              this.entity('foo')
                .data$({ x: 3 })
                .save$(function (err, foo3) {
                  if (err) return done(err)

                  assert.deepEqual(tmp, { saves: { a: [1, 3], b: [2] } })
                  return fin()
                })
            })
        })
    })
  })

  test('drop-callback-meta', function (t, fin) {
    let s0 = Seneca().test(fin).use(Entity)
    s0.make$('bar').data$({ y: 0 }).save$()

    s0.make$('foo')
      .data$({ x: 0 })
      .save$(function (err, foo0, meta) {
        assert.ok(null == err)
        assert.equal(foo0.x, 0)
        assert.equal(meta.pattern, 'cmd:save,sys:entity')
        assert.deepEqual(this.id, s0.id)

        let s1 = Seneca()
          .test(fin)
          .use(Entity, { meta: { provide: true } })
        s1.make$('foo')
          .data$({ x: 1 })
          .save$(function (err, foo1, meta) {
            assert.ok(null == err)
            assert.equal(foo1.x, 1)
            assert.equal(meta.pattern, 'cmd:save,sys:entity')
            assert.deepEqual(this.id, s1.id)

            let s2 = Seneca()
              .test(fin)
              .use(Entity, { meta: { provide: false } })
            s2.make$('foo')
              .data$({ x: 2 })
              .save$(function (err, foo2, meta) {
                assert.ok(null == err)
                assert.equal(foo2.x, 2)
                assert.equal(meta, undefined)
                assert.deepEqual(this.id, s2.id)

                s2.make$('bar').data$({ y: 2 }).save$()

                fin()
              })
          })
      })
  })

  test('translation-role-entity', async function () {
    const si = Seneca({ legacy: false }).use('..').test()

    let f0 = await si.entity('foo').save$({ f: 0 })
    let list = await si.post('role:entity,cmd:list,name:foo')
    assert.equal(list.length, 1)
    assert.partialDeepStrictEqual(list, [{ f: 0 }])

    si.message('role:entity,cmd:save', async function (msg) {
      msg.ent.r0 = 2
      return this.prior(msg)
    })

    let f1 = await si.entity('foo').save$({ f: 1 })
    assert.partialDeepStrictEqual(f1, { f: 1, r0: 2 })

    si.message('role:entity,cmd:save', async function (msg) {
      msg.ent.r1 = 3
      return this.prior(msg)
    })

    let f2 = await si.entity('foo').save$({ f: 2 })
    assert.partialDeepStrictEqual(f2, { f: 2, r0: 2, r1: 3 })

    si.message('sys:entity,cmd:save', async function (msg) {
      msg.ent.s0 = 4
      return this.prior(msg)
    })

    let f3 = await si.entity('foo').save$({ f: 3 })
    assert.partialDeepStrictEqual(f3, { f: 3, r0: 2, r1: 3, s0: 4 })

    si.message('sys:entity,cmd:save', async function (msg) {
      msg.ent.s1 = 5
      return this.prior(msg)
    })

    let f4 = await si.entity('foo').save$({ f: 4 })
    assert.partialDeepStrictEqual(f4, { f: 4, r0: 2, r1: 3, s0: 4, s1: 5 })

    si.message('role:entity,cmd:save', async function (msg) {
      msg.ent.r2 = 6
      return this.prior(msg)
    })

    let f5 = await si.entity('foo').save$({ f: 5 })
    assert.partialDeepStrictEqual(f5, {
      f: 5,
      r0: 2,
      r1: 3,
      s0: 4,
      s1: 5,
      r2: 6,
    })

    si.message('sys:entity,cmd:save', async function (msg) {
      msg.ent.s2 = 7
      return this.prior(msg)
    })

    let f6 = await si.entity('foo').save$({ f: 6 })
    assert.partialDeepStrictEqual(f6, {
      f: 6,
      r0: 2,
      r1: 3,
      s0: 4,
      s1: 5,
      r2: 6,
      s2: 7,
    })
  })

  test('directive', async function () {
    const si = Seneca({ legacy: false }).use('..').test()
    await si.ready()

    si.message('sys:entity,cmd:save', async function fooSave(msg) {
      if (msg.foo$) {
        msg.ent.foo = 'FOO:' + msg.foo$
      }
      return this.prior(msg)
    })

    let b0 = si.entity('bar').data$({ x: 1, directive$: { foo$: 'zed' } })
    assert.partialDeepStrictEqual({ ...b0.directive$ }, { foo$: 'zed' })

    let b0s = await b0.save$()
    assert.partialDeepStrictEqual(b0s.data$(), {
      x: 1,
      foo: 'FOO:zed',
    })
  })

  test('shared-prototype-and-fast-make', async function () {
    const si = Seneca({ legacy: false }).use('..').test()
    await si.ready()

    const Foo = si.entity('foo')
    const e1 = Foo.make$({ a: 1, b_$: 2, id$: 'custom-id' })
    const e2 = Foo.make$({ a: 3 })

    // All Entity instances share a single prototype (no per-instance setPrototypeOf).
    assert.strictEqual(Object.getPrototypeOf(e1), Object.getPrototypeOf(e2))
    assert.strictEqual(Object.getPrototypeOf(e1), Object.getPrototypeOf(Foo))

    // Internal helpers remain non-enumerable.
    assert.deepEqual(Object.keys(e1), ['entity$', 'a', 'b', 'id$'])
    assert.equal(e1.b, 2)
    assert.equal(e1.id$, 'custom-id')

    // Existing entity passed to make$ is returned as-is.
    assert.strictEqual(Foo.make$(e1), e1)

    // Canon override props bypass the fast path and resolve properly.
    const overridden = Foo.make$({ entity$: 'z/b/n', x: 1 })
    assert.equal(overridden.canon$({ string: true }), 'z/b/n')
    assert.equal(overridden.x, 1)

    // Mutating an instance's canon does not affect its template entity.
    e2.canon$({ change: { name: 'bar' }, name: 'bar' })
    assert.equal(e2.canon$({ string: true }), '-/-/bar')
    assert.equal(Foo.canon$({ string: true }), '-/-/foo')

    // Lazy custom$ and directive$ are isolated per instance and non-enumerable.
    e1.custom$({ tag: 'one' })
    assert.equal(e1.custom$.tag, 'one')
    assert.equal(e2.custom$.tag, undefined)
    assert.ok(!Object.keys(e1).includes('custom$'))

    e1.directive$({ x$: 42 })
    assert.equal(e1.directive$.x$, 42)
    assert.equal(e2.directive$.x$, undefined)
    assert.ok(!Object.keys(e1).includes('directive$'))

    // Promise operations with meta$: true keep meta$ isolated per result and off Entity.prototype.
    const saved1 = await Foo.make$({ a: 10 }).save$({ meta$: true })
    const saved2 = await Foo.make$({ a: 20 }).save$({ meta$: true })
    const savedPlain = await Foo.make$({ a: 30 }).save$()

    assert.ok(saved1.meta$ && saved2.meta$)
    assert.notStrictEqual(saved1.meta$, saved2.meta$)
    assert.notEqual(saved1.meta$.id, saved2.meta$.id)
    assert.ok(!Object.keys(saved1).includes('meta$'))
    assert.strictEqual(savedPlain.meta$, undefined)
    assert.strictEqual(Object.getPrototypeOf(saved1).meta$, undefined)

    // Other Seneca instances do not inherit meta$ either.
    const si2 = Seneca({ legacy: false }).use('..').test()
    await si2.ready()
    const fresh = si2.entity('foo').make$({ a: 99 })
    assert.strictEqual(fresh.meta$, undefined)

    await si2.close()
    await si.close()
  })
})

function jj(x) {
  return JSON.parse(JSON.stringify(x))
}

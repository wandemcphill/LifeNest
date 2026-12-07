import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

const decoratorFactory = () => {
  return function decorator() {
    return undefined;
  };
};
const nestCommonStub = {
  Injectable: decoratorFactory,
  Optional: decoratorFactory,
};
const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;

moduleWithLoad._load = function loadWithNestCommonStub(
  request: string,
  parent: NodeModule | null,
  isMain: boolean,
) {
  if (request === '@nestjs/common') {
    return nestCommonStub;
  }

  return originalLoad(request, parent, isMain);
};

const { SearchService } = require('../src/modules/search/search.service') as typeof import(
  '../src/modules/search/search.service'
);

const SEEDED_TITLES = [
  'Verified LifeNest Gynecologist',
  'NAFDAC Approved Herbal Storefront',
];

test('search does not invent a gynecologist or an approved herbal storefront', () => {
  const search = new SearchService();
  const results = search.search('').results;

  assert.equal(results.length, 0);
  for (const title of SEEDED_TITLES) {
    assert.equal(results.some((result) => result.title === title), false);
    assert.equal(search.search(title).results.length, 0);
  }
});

test('an empty SearchDocument table stays empty and approved rows round-trip', async () => {
  const upserts: Array<{ create: Record<string, unknown> }> = [];
  const deletes: Array<{ where: { entityId: string } }> = [];
  const prisma = {
    searchDocument: {
      findMany: async () => [],
      upsert: async (args: { create: Record<string, unknown> }) => {
        upserts.push(args);
        return args.create;
      },
      deleteMany: async (args: { where: { entityId: string } }) => {
        deletes.push(args);
        return { count: 1 };
      },
    },
  };
  const search = new SearchService(undefined, prisma as never);

  await search.hydrateFromPersistence();
  const empty = search.search('gynecologist');
  assert.equal(empty.results.length, 0);
  for (const title of SEEDED_TITLES) {
    assert.equal(empty.results.some((result) => result.title === title), false);
  }

  const rejected = search.indexDocument({
    id: 'pro-rejected',
    type: 'professional',
    title: 'Unverified person',
    verified: false,
    moderationSafe: true,
    approved: false,
    tags: [],
  });
  assert.equal(rejected.indexed, false);
  await search.flushPersistence();
  assert.equal(upserts.length, 0);

  const indexed = search.indexDocument({
    id: 'pro-1',
    type: 'professional',
    title: 'Ada Okafor',
    district: 'medsphere',
    verified: true,
    moderationSafe: true,
    approved: true,
    approvalStatus: 'approved',
    rating: 4.2,
    tags: ['midwife'],
  });
  assert.equal(indexed.indexed, true);
  await search.flushPersistence();
  assert.equal(upserts.length, 1);
  assert.equal(upserts[0].create.entityId, 'pro-1');
  assert.equal(upserts[0].create.entityType, 'professional');
  assert.equal(upserts[0].create.title, 'Ada Okafor');
  assert.equal(upserts[0].create.district, 'medsphere');
  assert.equal(upserts[0].create.verified, true);

  const rows = upserts.map((entry) => entry.create);
  const reloaded = new SearchService(undefined, {
    searchDocument: {
      findMany: async () => rows,
      upsert: async () => undefined,
      deleteMany: async () => ({ count: 0 }),
    },
  } as never);
  await reloaded.hydrateFromPersistence();
  const found = reloaded.search('ada').results;
  assert.equal(found.length, 1);
  assert.equal(found[0].id, 'pro-1');
  assert.equal(found[0].type, 'professional');
  assert.equal(found[0].district, 'medsphere');
  assert.equal(found[0].rating, 4.2);
  assert.deepEqual(found[0].tags, ['midwife']);
  for (const title of SEEDED_TITLES) {
    assert.equal(reloaded.search(title).results.length, 0);
  }

  search.removeDocument('pro-1');
  await search.flushPersistence();
  assert.equal(deletes.length, 1);
  assert.equal(deletes[0].where.entityId, 'pro-1');
});

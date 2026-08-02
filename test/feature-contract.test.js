const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (relative) => fs.readFileSync(path.join(__dirname, relative), 'utf8');
const modelModule = require.resolve(path.join(__dirname, '../app/models/note.model.js'));
const controllerModule = require.resolve(path.join(__dirname, '../app/controllers/note.controller.js'));
const calls = {};

function FakeNote(payload) { this.payload = payload; }
FakeNote.prototype.save = function () { calls.saved = this.payload; return Promise.resolve(this.payload); };
FakeNote.find = (query) => {
  calls.query = query;
  return { sort: (sort) => { calls.sort = sort; return Promise.resolve([]); } };
};
FakeNote.findByIdAndUpdate = (id, payload, options) => {
  calls.updated = { id, payload, options };
  return Promise.resolve(payload);
};
require.cache[modelModule] = { id: modelModule, filename: modelModule, loaded: true, exports: FakeNote };
delete require.cache[controllerModule];
const notes = require(controllerModule);

const response = () => {
  const result = { statusCode: 200, body: undefined };
  result.status = (statusCode) => { result.statusCode = statusCode; return result; };
  result.send = (body) => { result.body = body; return result; };
  return result;
};

test('note model supports indexed tags with a backwards-compatible default', () => {
  const source = read('../app/models/note.model.js');
  assert.match(source, /tags:\s*{\s*type:\s*\[String\],\s*default:\s*\[\]/);
});

test('notes collection searches, filters tags, and sorts', async () => {
  const res = response();
  await notes.findAll({ query: { q: 'launch+', tags: 'Work, Planning', sortBy: 'title', order: 'asc' } }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(calls.query.tags, { $all: ['work', 'planning'] });
  assert.deepEqual(calls.sort, { title: 1 });
  assert.equal(calls.query.$or[0].title.test('LAUNCH+'), true);
  assert.equal(calls.query.$or[1].content.test('launch plan'), false);
});

test('create and update normalize tags and reject invalid tags', async () => {
  const createResponse = response();
  await notes.create({ body: { title: 'Plan', content: 'Ship it', tags: ['Work', 'work', ''] } }, createResponse);
  assert.deepEqual(calls.saved.tags, ['work']);
  const updateResponse = response();
  await notes.update({ params: { noteId: 'abc' }, body: { content: 'Updated', tags: ['Ideas'] } }, updateResponse);
  assert.deepEqual(calls.updated.payload.tags, ['ideas']);
  assert.equal(calls.updated.options.runValidators, true);
  const invalidResponse = response();
  notes.create({ body: { content: 'Invalid', tags: 'work' } }, invalidResponse);
  assert.equal(invalidResponse.statusCode, 400);
});

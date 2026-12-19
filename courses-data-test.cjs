const assert = require('node:assert/strict');
const test = require('node:test');
const { Chess, validateFen } = require('chess.js');

test('os cursos têm aulas completas e sequências UCI legais', async () => {
  const { courses } = await import('./courses-data.mjs');
  assert.deepEqual(courses.map(({ id }) => id), ['fundamentos', 'tatica', 'finais']);
  for (const course of courses) {
    for (const field of ['title', 'description', 'source', 'sourceUrl']) {
      assert.equal(typeof course[field], 'string', `${course.id}/${field}`);
      assert.ok(course[field].trim(), `${course.id}/${field}`);
    }
    assert.equal(new URL(course.sourceUrl).protocol, 'https:', course.id);
    assert.ok(Array.isArray(course.lessons) && course.lessons.length >= 4, course.id);
    assert.equal(new Set(course.lessons.map(({ title }) => title)).size, course.lessons.length, course.id);
    for (const lesson of course.lessons) {
      const context = `${course.id}/${lesson.title}`;
      for (const field of ['title', 'fen', 'intro', 'hint', 'explanation']) {
        assert.equal(typeof lesson[field], 'string', `${context}/${field}`);
        assert.ok(lesson[field].trim(), `${context}/${field}`);
      }
      assert.ok(validateFen(lesson.fen).ok, `${context}: FEN inválida`);
      const chess = new Chess(lesson.fen);
      const player = chess.turn();
      assert.ok(Array.isArray(lesson.line) && lesson.line.length % 2 === 1, context);
      for (const [index, uci] of lesson.line.entries()) {
        const moveContext = `${context}, lance ${index + 1} (${uci})`;
        assert.equal(chess.turn() === player, index % 2 === 0, moveContext);
        assert.ok(!chess.isGameOver(), moveContext);
        assert.match(uci, /^[a-h][1-8][a-h][1-8][qrbn]?$/, moveContext);
        const move = { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] };
        assert.doesNotThrow(() => assert.equal(chess.move(move).lan, uci, moveContext), moveContext);
      }
    }
  }
});

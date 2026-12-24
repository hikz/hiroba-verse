const assert = require('node:assert/strict');
const { before, after, test } = require('node:test');
const path = require('node:path');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { createServer } = require('vite');

let server;
let Icons;
let getUserAndRepos;

before(async () => {
  server = await createServer({
    root: path.resolve(__dirname, '..'),
    configFile: false,
    server: { middlewareMode: true },
    appType: 'custom',
    esbuild: { jsx: 'automatic' },
  });
  ({ default: Icons } = await server.ssrLoadModule('/src/components/Icons.jsx'));
  ({ getUserAndRepos } = await server.ssrLoadModule('/src/services/githubService.js'));
});

after(async () => {
  await server?.close();
});

function renderIcon(iconName) {
  return renderToStaticMarkup(React.createElement(Icons, { iconName, className: 'w-6 h-6' }));
}

function mockFetch(t, responses) {
  const original = global.fetch;
  const calls = [];
  global.fetch = async (url) => {
    calls.push(url);
    const response = responses[calls.length - 1];
    assert.ok(response, `Unexpected request: ${url}`);
    return { ok: true, status: 200, ...response, json: async () => response.body };
  };
  t.after(() => { global.fetch = original; });
  return calls;
}

test('unknown and missing languages render the default icon instead of crashing React', () => {
  const fallback = renderIcon('default');
  assert.match(fallback, /<svg/);
  for (const language of ['CSS', 'HTML', 'C#', 'Jupyter Notebook', '', null, undefined, 'constructor', '__proto__']) {
    assert.equal(renderIcon(language), fallback, `Language: ${language}`);
  }
});

test('known language and social icons still render with normalized names', () => {
  assert.equal(renderIcon(' JavaScript '), renderIcon('javascript'));
  assert.notEqual(renderIcon('JavaScript'), renderIcon('default'));
  for (const name of ['python', 'php', 'typescript', 'rust', 'c++', 'go', 'java', 'github', 'ig', 'medium', 'linkedin']) {
    assert.match(renderIcon(name), /<svg/);
  }
});

test('a CSS fork and a repository without a language remain renderable without extra requests', async (t) => {
  const profile = { login: 'hikz' };
  const repos = [
    { id: 1, name: 'original', fork: false, language: 'JavaScript' },
    { id: 2, name: 'forked', fork: true, language: 'CSS' },
    { id: 3, name: 'empty', fork: false, language: null },
  ];
  const calls = mockFetch(t, [{ body: profile }, { body: repos }]);
  const result = await getUserAndRepos();
  assert.deepEqual(result, [profile, repos]);
  assert.deepEqual(calls, [
    'https://api.github.com/users/hikz',
    'https://api.github.com/users/hikz/repos',
  ]);
  for (const repo of result[1]) assert.match(renderIcon(repo.language), /<svg/);
});

test('a profile API rate limit returns a clear error and stops further requests', async (t) => {
  const calls = mockFetch(t, [{ ok: false, status: 403 }]);
  await assert.rejects(getUserAndRepos(), /profil GitHub \(403\)/);
  assert.equal(calls.length, 1);
});

test('a repository API failure returns a clear error', async (t) => {
  mockFetch(t, [{ body: { login: 'hikz' } }, { ok: false, status: 503 }]);
  await assert.rejects(getUserAndRepos(), /repositori GitHub \(503\)/);
});

test('an invalid repository response is rejected before rendering', async (t) => {
  mockFetch(t, [{ body: { login: 'hikz' } }, { body: { message: 'Unexpected response' } }]);
  await assert.rejects(getUserAndRepos(), /Data repositori GitHub tidak valid/);
});

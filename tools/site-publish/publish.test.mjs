import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { build, scanContent, verify } from './package.mjs';
import { checkCredential, checkDestination, checkEnvironment, checkTip, checkTrigger, destino, dryRunFlags, uploadFlags, failureDetail, lerDestino, promotionProof, request, StepError, uploadedVersion } from './publish.mjs';

const repo = destino.repo;
const sha = 'a'.repeat(40);
const previous = '11111111-1111-4111-9111-111111111111';
const next = '22222222-2222-4222-9222-222222222222';

test('the destination file is strict and fails closed on anything malformed', () => {
  assert.deepEqual(lerDestino('{"repo":"owner/name","repoId":null}'), { repo: 'owner/name', repoId: null });
  assert.deepEqual(lerDestino('{"repo":"owner/name","repoId":7}'), { repo: 'owner/name', repoId: 7 });
  for (const bad of ['{}', 'null', '[]', '{"repo":"owner","repoId":null}', '{"repo":"a/b/c","repoId":null}', '{"repo":"owner/name"}',
    '{"repo":"owner/name","repoId":0}', '{"repo":"owner/name","repoId":"7"}', '{"repo":"owner/name","repoId":1.5}', '{"repo":"../x/y","repoId":null}']) {
    assert.throws(() => lerDestino(bad), bad);
  }
  assert.throws(() => lerDestino('nao e json'));
});

test('a pinned repository ID must match the run and the event', () => {
  const alvo = { repo, repoId: 4242 };
  const env = {
    GITHUB_EVENT_NAME: 'workflow_run', GITHUB_REF: 'refs/heads/main', GITHUB_REF_PROTECTED: 'true',
    GITHUB_REPOSITORY: repo, GITHUB_REPOSITORY_ID: '4242', GITHUB_SHA: sha, GITHUB_WORKFLOW_SHA: sha, SITE_SOURCE_SHA: sha,
    GITHUB_WORKFLOW_REF: `${repo}/.github/workflows/publish-site.yml@refs/heads/main`, GITHUB_RUN_ATTEMPT: '1', GITHUB_RUN_ID: '123',
  };
  const event = {
    repository: { id: 4242, full_name: repo, default_branch: 'main' },
    workflow_run: { name: 'CI', event: 'push', status: 'completed', conclusion: 'success', head_branch: 'main', head_sha: sha,
      head_repository: { full_name: repo }, repository: { full_name: repo } },
  };
  checkTrigger(env, event, alvo);
  assert.throws(() => checkTrigger({ ...env, GITHUB_REPOSITORY_ID: '1' }, event, alvo));
  assert.throws(() => checkTrigger(env, { ...event, repository: { ...event.repository, id: 1 } }, alvo));
  assert.throws(() => checkTrigger({ ...env, GITHUB_REPOSITORY: 'owner/outro' }, event, alvo));
  assert.throws(() => checkTrigger({ ...env, GITHUB_REPOSITORY_ID: undefined }, event, alvo));
});

test('only a successful CI push on the protected main tip of the destination repository can proceed', () => {
  const alvo = { repo, repoId: 4242 };
  const env = {
    GITHUB_EVENT_NAME: 'workflow_run', GITHUB_REF: 'refs/heads/main', GITHUB_REF_PROTECTED: 'true',
    GITHUB_REPOSITORY: repo, GITHUB_REPOSITORY_ID: '4242', GITHUB_SHA: sha, GITHUB_WORKFLOW_SHA: sha, SITE_SOURCE_SHA: sha,
    GITHUB_WORKFLOW_REF: `${repo}/.github/workflows/publish-site.yml@refs/heads/main`, GITHUB_RUN_ATTEMPT: '1', GITHUB_RUN_ID: '123',
  };
  const event = {
    repository: { id: 4242, full_name: repo, private: false, default_branch: 'main' },
    workflow_run: { name: 'CI', event: 'push', status: 'completed', conclusion: 'success', head_branch: 'main', head_sha: sha,
      head_repository: { full_name: repo }, repository: { full_name: repo } },
  };
  checkTrigger(env, event, alvo);
  for (const mutation of [{ GITHUB_REF: 'refs/tags/main' }, { GITHUB_REF_PROTECTED: 'false' }, { GITHUB_WORKFLOW_SHA: 'b'.repeat(40) },
    { GITHUB_RUN_ATTEMPT: '2' }, { GITHUB_EVENT_NAME: 'workflow_dispatch' }, { GITHUB_REPOSITORY: 'other/fork' }, { GITHUB_REPOSITORY_ID: 'x' }, { GITHUB_SHA: 'b'.repeat(40) },
    { SITE_SOURCE_SHA: 'b'.repeat(40) }, { SITE_SOURCE_SHA: 'main' }]) {
    assert.throws(() => checkTrigger({ ...env, ...mutation }, event, alvo));
  }
  for (const mutation of [{ name: 'Outra' }, { event: 'pull_request' }, { conclusion: 'failure' }, { conclusion: 'cancelled' }, { status: 'in_progress' },
    { head_branch: 'feature' }, { head_sha: 'b'.repeat(40) }, { head_repository: { full_name: 'other/fork' } }, { repository: { full_name: 'other/fork' } }]) {
    assert.throws(() => checkTrigger(env, { ...event, workflow_run: { ...event.workflow_run, ...mutation } }, alvo));
  }
  assert.throws(() => checkTrigger(env, { ...event, workflow_run: undefined }, alvo));
  assert.throws(() => checkTrigger(env, { ...event, repository: { ...event.repository, full_name: 'other/fork' } }, alvo));
  assert.throws(() => checkTrigger(env, { ...event, repository: { ...event.repository, default_branch: 'dev' } }, alvo));
});

test('a null repository ID denies the publication', () => {
  const env = {
    GITHUB_EVENT_NAME: 'workflow_run', GITHUB_REF: 'refs/heads/main', GITHUB_REF_PROTECTED: 'true',
    GITHUB_REPOSITORY: repo, GITHUB_REPOSITORY_ID: '4242', GITHUB_SHA: sha, GITHUB_WORKFLOW_SHA: sha, SITE_SOURCE_SHA: sha,
    GITHUB_WORKFLOW_REF: `${repo}/.github/workflows/publish-site.yml@refs/heads/main`, GITHUB_RUN_ATTEMPT: '1', GITHUB_RUN_ID: '123',
  };
  const event = {
    repository: { id: 4242, full_name: repo, default_branch: 'main' },
    workflow_run: { name: 'CI', event: 'push', status: 'completed', conclusion: 'success', head_branch: 'main', head_sha: sha,
      head_repository: { full_name: repo }, repository: { full_name: repo } },
  };
  checkTrigger(env, event, { repo, repoId: 4242 });
  assert.throws(() => checkTrigger(env, event, { repo, repoId: null }), error => failureDetail(error) === ' [etapa: checkTrigger; regra: repositório da execução]');
});

test('protected environment requires literal main only, no admin bypass and the attested ID', () => {
  const name = 'site-production';
  const config = { id: 15, name, can_admins_bypass: false, deployment_branch_policy: { protected_branches: false, custom_branch_policies: true }, protection_rules: [] };
  const branches = { total_count: 1, branch_policies: [{ name: 'main', type: 'branch' }] };
  checkEnvironment(config, branches, name, '15');
  checkEnvironment(config, branches, name, null);
  for (const bad of [{}, { ...config, name: 'other' }, { ...config, id: 0 }, { ...config, can_admins_bypass: true },
    { ...config, deployment_branch_policy: { protected_branches: true, custom_branch_policies: false } }]) {
    assert.throws(() => checkEnvironment(bad, branches, name, null));
  }
  for (const candidate of [{ name: '*', type: 'branch' }, { name: 'main', type: 'tag' }, { name: 'dev', type: 'branch' }]) {
    assert.throws(() => checkEnvironment(config, { ...branches, branch_policies: [candidate] }, name, null));
  }
  assert.throws(() => checkEnvironment(config, { total_count: 2, branch_policies: [...branches.branch_policies, { name: 'dev', type: 'branch' }] }, name, null));
  for (const proof of [undefined, '', '16', 15]) assert.throws(() => checkEnvironment(config, branches, name, proof));
});

test('only the attested account token, existing Worker and exact new version are accepted', () => {
  const credential = { CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32), APPROVED_TOKEN_ID: 'b'.repeat(32),
    CLOUDFLARE_API_TOKEN: `cfat_${'x'.repeat(48)}` };
  checkCredential(credential);
  for (const bad of [{ CLOUDFLARE_API_TOKEN: '' }, { CLOUDFLARE_API_TOKEN: 'a'.repeat(40) },
    { CLOUDFLARE_ACCOUNT_ID: '../other' }, { APPROVED_TOKEN_ID: '' }]) {
    assert.throws(() => checkCredential({ ...credential, ...bad }));
  }
  const worker = { name: 'mexerica-site' };
  const preview = { enabled: false, previews_enabled: false };
  const active = { deployments: [{ versions: [{ version_id: previous, percentage: 100 }] }] };
  const service = { default_environment: { script: { tags: ['safe'] } } };
  assert.equal(checkDestination(worker, preview, active, service), previous);
  assert.equal(checkDestination(worker, preview, active, service, previous), previous);
  assert.throws(() => checkDestination(worker, preview, active, service, next));
  assert.throws(() => checkDestination({ name: 'other' }, preview, active, service));
  assert.throws(() => checkDestination(worker, { ...preview, previews_enabled: true }, active, service));
  assert.throws(() => checkDestination(worker, preview, { deployments: [] }, service));
  assert.throws(() => checkDestination(worker, preview, { deployments: [{ versions: [{ version_id: 'latest', percentage: 100 }] }] }, service));
  assert.throws(() => checkDestination(worker, preview, { deployments: [{ versions: [{ version_id: previous, percentage: 50 }] }] }, service));
  assert.throws(() => checkDestination(worker, preview, { deployments: [{ versions: [{ version_id: previous, percentage: 50 }, { version_id: next, percentage: 50 }] }] }, service));
  assert.throws(() => checkDestination(worker, preview, active, { default_environment: { script: { tags: ['cf:service=other'] } } }));
  const result = { type: 'version-upload', version: 1, worker_name: worker.name, worker_name_overridden: false, version_id: next };
  assert.equal(uploadedVersion(JSON.stringify(result), previous), next);
  for (const bad of [{ worker_name: 'other' }, { version_id: previous }, { version_id: 'latest' },
    { wrangler_environment: 'production' }, { preview_url: 'https://example.invalid' }]) {
    assert.throws(() => uploadedVersion(JSON.stringify({ ...result, ...bad }), previous));
  }
  assert.throws(() => uploadedVersion(`${JSON.stringify(result)}\n${JSON.stringify(result)}`, previous));
  const session = JSON.stringify({ type: 'wrangler-session', version: 1 });
  assert.equal(uploadedVersion(`${session}\n${JSON.stringify(result)}\n`, previous), next);
  assert.throws(() => uploadedVersion(session, previous), error => error instanceof StepError && error.rule.includes('version-upload ausente'));
  assert.throws(() => uploadedVersion(`${session}\n${JSON.stringify({ ...result, type: 'other' })}`, previous), error => error instanceof StepError && error.rule.includes('version-upload ausente'));
  assert.throws(() => uploadedVersion(`${session}\n${JSON.stringify(result)}\n${JSON.stringify(result)}`, previous), error => error instanceof StepError && error.rule.includes('version-upload ausente'));
  assert.throws(() => uploadedVersion(`${session}\n${JSON.stringify({ ...result, preview_url: 'https://example.invalid' })}`, previous), error => error instanceof StepError && error.rule.includes('campo preview_url'));
});

test('package of the validated commit, byte changes, symlink, private paths and complete text scan', () => {
  const temp = mkdtempSync(join(tmpdir(), 'site-publish-test-'));
  try {
    const source = process.env.SITE_TEST_SOURCE ?? '.';
    const head = execFileSync('git', ['-C', source, 'rev-parse', 'HEAD']).toString().trim();
    const target = join(temp, 'package');
    const digest = build(source, target, head);
    assert.equal(build(source, join(temp, 'second'), head), digest);
    assert.throws(() => build(source, join(temp, 'wrong'), 'b'.repeat(40)), /fora do SHA/);
    assert.throws(() => build(source, join(temp, 'bad'), 'HEAD'), /fora do SHA/);
    verify(target, digest);
    assert.throws(() => verify(target, 'f'.repeat(64)));
    scanContent(target, 'Synthetic phrase for test');
    assert.throws(() => scanContent(target, ''));
    const html = join(target, 'site/index.html');
    const original = readFileSync(html);
    writeFileSync(html, '\n<!-- TRACK-123 -->');
    assert.throws(() => scanContent(target, 'Synthetic phrase for test'), /conteúdo interno/);
    assert.throws(() => verify(target, digest));
    writeFileSync(html, original);
    for (const ext of ['css', 'js', 'json', 'xml', 'svg']) {
      const file = join(target, `site/test.${ext}`);
      writeFileSync(file, 'SYNTHETIC &#112;hrase for test');
      assert.throws(() => scanContent(target, 'Synthetic phrase for test'), /conteúdo interno/);
      rmSync(file);
    }
    for (const path of ['site/.hidden.html', 'site/private.html', 'site/commercial.html', 'commercial']) {
      const pathToReject = join(target, path);
      mkdirSync(pathToReject);
      assert.throws(() => verify(target, digest));
      rmSync(pathToReject, { recursive: true });
    }
    const link = join(target, 'site/link.html');
    symlinkSync(html, link);
    assert.throws(() => verify(target, digest), /Tipo/);
    rmSync(link);
    const cfg = join(target, 'wrangler.jsonc');
    const config = readFileSync(cfg, 'utf8');
    for (const changed of [config.replace('mexerica-site', 'other'), config.replace('www.mexerica.app', 'example.invalid'),
      config.replace('"ASSETS"', '"OTHER"')]) {
      writeFileSync(cfg, changed);
      assert.throws(() => verify(target, digest), /divergentes/);
    }
    writeFileSync(cfg, config);
    verify(target, digest);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

test('failures name the step, rule, HTTP status and numeric codes without leaking any value', async () => {
  const secret = `cfat_${'S'.repeat(48)}`;
  const account = 'c'.repeat(32);
  const credential = { CLOUDFLARE_ACCOUNT_ID: account, APPROVED_TOKEN_ID: 'b'.repeat(32), CLOUDFLARE_API_TOKEN: secret };
  const rules = [
    [{ CLOUDFLARE_ACCOUNT_ID: '../other' }, 'conta: formato'],
    [{ APPROVED_TOKEN_ID: `${secret} ` }, 'id do token: formato'],
    [{ CLOUDFLARE_API_TOKEN: ` ${secret}` }, 'token: prefixo'],
    [{ CLOUDFLARE_API_TOKEN: `${secret}\n` }, 'token: caracteres ou tamanho'],
  ];
  for (const [bad, rule] of rules) {
    const env = { ...credential, ...bad };
    let error;
    try { checkCredential(env); } catch (caught) { error = caught; }
    assert.ok(error instanceof StepError);
    assert.equal(error.step, 'checkCredential');
    assert.equal(error.rule, rule);
    const text = `${failureDetail(error)} ${error.message} ${error.stack}`;
    for (const value of Object.values(env)) assert.ok(!text.includes(value));
    assert.ok(!text.includes(secret) && !text.includes(account));
  }

  let error;
  try { checkDestination({ name: 'other' }, { enabled: false, previews_enabled: false }, {}, {}); } catch (caught) { error = caught; }
  assert.equal(failureDetail(error), ' [etapa: checkDestination; regra: nome do Worker]');

  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response(JSON.stringify({ success: false,
      errors: [{ code: 9109, message: `token ${secret} account ${account}` }, { code: 'texto' }, { code: 10000 }] }), { status: 403 });
    error = undefined;
    try { await request(`https://api.example.invalid/${account}`, secret, {}, undefined, 'tokens/verify'); } catch (caught) { error = caught; }
    assert.equal(failureDetail(error), ' [etapa: tokens/verify; regra: API não confirmou; HTTP 403; códigos: 9109,10000]');
    const text = `${failureDetail(error)} ${error.message} ${error.stack}`;
    assert.ok(!text.includes(secret) && !text.includes(account) && !text.includes('example.invalid'));

    globalThis.fetch = async () => new Response('<html>erro</html>', { status: 502 });
    error = undefined;
    try { await request('https://api.example.invalid/', secret, {}, undefined, 'checkLive antes do upload: worker'); } catch (caught) { error = caught; }
    assert.equal(failureDetail(error), ' [etapa: checkLive antes do upload: worker; regra: API não confirmou; HTTP 502]');

    globalThis.fetch = async () => { throw new TypeError(`falha com ${secret}`); };
    error = undefined;
    try { await request('https://api.example.invalid/', secret, {}, undefined, 'promoção'); } catch (caught) { error = caught; }
    assert.equal(failureDetail(error), ' [etapa: promoção; regra: sem resposta ou redirecionamento]');
    assert.ok(!`${error.message} ${error.stack}`.includes(secret));
  } finally {
    globalThis.fetch = original;
  }
  assert.equal(failureDetail(new Error('qualquer coisa com segredo')), '');
});

test('a publication only proceeds while the protected main tip is still the validated source', async () => {
  const env = { GH_TOKEN: 'ghs_synthetic', SITE_SOURCE_SHA: sha };
  const original = globalThis.fetch;
  const answer = body => async () => new Response(JSON.stringify(body), { status: 200 });
  try {
    globalThis.fetch = answer({ protected: true, commit: { sha } });
    await checkTip(env, 'github: main antes da promoção');
    for (const body of [{ protected: true, commit: { sha: 'b'.repeat(40) } }, { protected: false, commit: { sha } }, { commit: { sha } }, {}]) {
      globalThis.fetch = answer(body);
      await assert.rejects(checkTip(env, 'github: main antes da promoção'), error => error instanceof StepError &&
        failureDetail(error) === ' [etapa: github: main antes da promoção; regra: main desprotegida ou já avançou além da fonte]');
    }
    globalThis.fetch = async () => new Response('{}', { status: 403 });
    await assert.rejects(checkTip(env, 'github: main antes do upload'), error => failureDetail(error).includes('HTTP 403'));
  } finally {
    globalThis.fetch = original;
  }
});

test('the real upload omits --strict while the dry-run keeps it', () => {
  assert.ok(!uploadFlags(sha).includes('--strict'));
  assert.deepEqual(uploadFlags(sha), ['--tag', sha, '--keep-vars']);
  assert.ok(dryRunFlags.includes('--strict') && dryRunFlags.includes('--dry-run'));
});

test('the promotion read back from the deployment (the POST only returns its id) must be one deployment of the uploaded version at 100% and names only the failing field', () => {
  const deployment = { id: '33333333-3333-4333-9333-333333333333', versions: [{ version_id: next, percentage: 100 }] };
  promotionProof(deployment, deployment.id, next);
  const rule = (result) => { try { promotionProof(result, deployment.id, next); } catch (error) { return error instanceof StepError ? error.rule : 'outro'; } return 'aceito'; };
  assert.match(rule({ ...deployment, id: 'x' }), /campo id /);
  assert.match(rule({ ...deployment, id: previous }), /campo id /);
  assert.match(rule({ ...deployment, versions: [] }), /campo versions /);
  assert.match(rule({ ...deployment, versions: deployment.versions.concat(deployment.versions) }), /campo versions /);
  assert.match(rule({ ...deployment, versions: [{ version_id: previous, percentage: 100 }] }), /campo version_id /);
  assert.match(rule({ ...deployment, versions: [{ version_id: next, percentage: 50 }] }), /campo percentage /);
  assert.match(rule({ ...deployment, versions: [{ version_id: next, percentage: '100' }] }), /campo percentage /);
  assert.match(rule({}), /campo id /);
});

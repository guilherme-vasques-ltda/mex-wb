import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build, scanContent, verify, WORKER } from './package.mjs';

export function lerDestino(texto) {
  const alvo = JSON.parse(texto);
  const valido = alvo && typeof alvo === 'object' && /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(alvo.repo) &&
    (alvo.repoId === null || (Number.isSafeInteger(alvo.repoId) && alvo.repoId > 0));
  if (!valido) throw new Error('destino.json inválido.');
  return { repo: alvo.repo, repoId: alvo.repoId };
}

export const destino = lerDestino(readFileSync(fileURLToPath(new URL('./destino.json', import.meta.url)), 'utf8'));
const { repo } = destino;
const idConfere = (id, alvo = destino) => alvo.repoId !== null && String(id) === String(alvo.repoId);
const main = 'refs/heads/main';
const environment = 'site-production';
const gitHub = `https://api.github.com/repos/${repo}`;
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const hexId = /^[a-f0-9]{32}$/;
const sha = /^[a-f0-9]{40}$/;

export class StepError extends Error {
  constructor(step, rule, status, codes = []) {
    super('Falha em etapa de publicação.');
    this.step = step;
    this.rule = rule;
    this.status = Number.isSafeInteger(status) ? status : undefined;
    this.codes = codes.filter(Number.isSafeInteger).slice(0, 5);
  }
}

function gate(ok, step, rule) {
  if (!ok) throw new StepError(step, rule);
}

export function failureDetail(error) {
  if (!(error instanceof StepError)) return '';
  return ` [etapa: ${error.step}; regra: ${error.rule}${error.status ? `; HTTP ${error.status}` : ''}${error.codes.length ? `; códigos: ${error.codes.join(',')}` : ''}]`;
}

export function checkTrigger(env, event, alvo = destino) {
  const step = 'checkTrigger';
  const repo = alvo.repo;
  const run = event.workflow_run ?? {};
  gate(env.GITHUB_EVENT_NAME === 'workflow_run', step, 'evento diferente de workflow_run');
  gate(env.GITHUB_REF === main && env.GITHUB_REF_PROTECTED === 'true', step, 'ref: main protegida');
  gate(env.GITHUB_REPOSITORY === repo && /^[1-9]\d*$/.test(env.GITHUB_REPOSITORY_ID ?? '') && idConfere(env.GITHUB_REPOSITORY_ID, alvo), step, 'repositório da execução');
  gate(env.GITHUB_WORKFLOW_REF === `${repo}/.github/workflows/publish-site.yml@${main}`, step, 'workflow: ref');
  gate(sha.test(env.GITHUB_SHA) && env.GITHUB_WORKFLOW_SHA === env.GITHUB_SHA, step, 'workflow: SHA');
  gate(env.GITHUB_RUN_ATTEMPT === '1' && /^[1-9]\d*$/.test(env.GITHUB_RUN_ID), step, 'execução: tentativa ou ID');
  gate(Number.isSafeInteger(event.repository?.id) && idConfere(event.repository.id, alvo) && event.repository?.full_name === repo &&
    event.repository?.default_branch === 'main', step, 'repositório do evento: ID, nome ou branch padrão');
  gate(run.name === 'CI' && run.event === 'push' && run.status === 'completed' && run.conclusion === 'success', step,
    'CI: não é um push concluído com sucesso');
  gate(run.head_branch === 'main' && run.head_repository?.full_name === repo && run.repository?.full_name === repo, step, 'CI: branch ou repositório de origem');
  gate(sha.test(run.head_sha) && run.head_sha === env.SITE_SOURCE_SHA && run.head_sha === env.GITHUB_SHA, step,
    'CI: SHA diferente da fonte ou da ponta da main');
}

export function checkEnvironment(config, branches, name, proof) {
  const step = 'checkEnvironment';
  gate(config.name === name && Number.isSafeInteger(config.id) && config.id > 0, step, 'ambiente: nome ou ID');
  gate(config.deployment_branch_policy?.protected_branches === false && config.deployment_branch_policy?.custom_branch_policies === true,
    step, 'ambiente: política de branch');
  gate(branches.total_count === 1 && branches.branch_policies?.length === 1 &&
    branches.branch_policies[0].name === 'main' && branches.branch_policies[0].type === 'branch', step, 'ambiente: só a branch main');
  gate(!Object.hasOwn(config, 'can_admins_bypass') || config.can_admins_bypass === false, step, 'ambiente: bypass de administradores');
  gate(proof === null || proof === String(config.id), step, 'ambiente: atestação do ID');
}

export async function request(url, token, headers = {}, body, label = 'api') {
  let response;
  try {
    response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', ...headers },
      method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new StepError(label, 'sem resposta ou redirecionamento');
  }
  if (!response.ok) {
    let codes = [];
    try {
      const errors = (await response.json()).errors;
      if (Array.isArray(errors)) codes = errors.map(error => error?.code);
    } catch {}
    throw new StepError(label, 'API não confirmou', response.status, codes);
  }
  return response.json();
}

const github = (env, path, label) => request(`${gitHub}${path}`, env.GH_TOKEN, { 'X-GitHub-Api-Version': '2022-11-28' }, undefined, label);

export async function checkTip(env, label) {
  const branch = await github(env, '/branches/main', label);
  gate(branch.protected === true && branch.commit?.sha === env.SITE_SOURCE_SHA, label, 'main desprotegida ou já avançou além da fonte');
}

async function protection(env, name, attested) {
  gate(env.GH_TOKEN && (name === environment || name === 'site-content-scan'), 'protection', 'ambiente não autorizado para leitura');
  const path = `/environments/${name}`;
  const [repository, config, branches] = await Promise.all([
    github(env, '', 'github: repositório'), github(env, path, 'github: ambiente'),
    github(env, `${path}/deployment-branch-policies`, 'github: política de branch'), checkTip(env, 'github: branch main'),
  ]);
  gate(Number.isSafeInteger(repository.id) && idConfere(repository.id) && repository.full_name === repo &&
    repository.default_branch === 'main', 'protection', 'repositório de destino e branch padrão');
  checkEnvironment(config, branches, name, attested ? env.ENVIRONMENT_PROOF : null);
}

export function checkCredential(env) {
  const step = 'checkCredential';
  const token = env.CLOUDFLARE_API_TOKEN ?? '';
  gate(hexId.test(env.CLOUDFLARE_ACCOUNT_ID), step, 'conta: formato');
  gate(hexId.test(env.APPROVED_TOKEN_ID), step, 'id do token: formato');
  gate(token.startsWith('cfat_'), step, 'token: prefixo');
  gate(/^cfat_[A-Za-z0-9_-]{41,100}$/.test(token), step, 'token: caracteres ou tamanho');
}

export function checkDestination(worker, subdomain, deployments, service, previous) {
  const step = 'checkDestination';
  const live = deployments.deployments?.[0]?.versions;
  const tags = service.default_environment?.script?.tags ?? [];
  gate(worker.name === WORKER, step, 'nome do Worker');
  gate(subdomain.enabled === false, step, 'workers.dev ligado');
  gate(subdomain.previews_enabled === false, step, 'previews ligados');
  gate(live?.length === 1, step, 'deployment ativo: quantidade de versões');
  gate(uuid.test(live[0].version_id), step, 'deployment ativo: formato da versão');
  gate(previous === undefined || live[0].version_id === previous, step, 'deployment ativo: mudou durante a publicação');
  gate(live[0].percentage === 100, step, 'deployment ativo: percentual');
  gate(service.default_environment?.script && Array.isArray(tags), step, 'serviço: script ou tags ausentes');
  gate(!tags.some(tag => /^cf:(?:service|environment)=/.test(tag)), step, 'serviço: tags cf:service ou cf:environment');
  return live[0].version_id;
}

export function uploadedVersion(output, previous) {
  const entries = output.trim().split('\n').map(line => JSON.parse(line)).filter(line => line?.type === 'version-upload');
  gate(entries.length === 1, 'upload', 'saída do Wrangler: version-upload ausente ou repetido');
  const [entry] = entries;
  const checks = {
    version: entry.version === 1,
    worker_name: entry.worker_name === WORKER,
    worker_name_overridden: entry.worker_name_overridden === false,
    wrangler_environment: !entry.wrangler_environment,
    preview_url: entry.preview_url == null,
    preview_alias_url: entry.preview_alias_url == null,
    version_id: uuid.test(entry.version_id) && entry.version_id !== previous,
  };
  const failed = Object.keys(checks).find(field => !checks[field]);
  gate(!failed, 'upload', `saída do Wrangler: campo ${failed} não comprovado`);
  return entry.version_id;
}

export function promotionProof(result, id, version) {
  const [entry] = result.versions ?? [];
  const checks = {
    id: uuid.test(result.id) && result.id === id,
    versions: result.versions?.length === 1,
    version_id: entry?.version_id === version,
    percentage: entry?.percentage === 100,
  };
  const failed = Object.keys(checks).find(field => !checks[field]);
  gate(!failed, 'promoção', `campo ${failed} não confirmado; confira o histórico antes de repetir`);
}

export const dryRunFlags = ['--dry-run', '--strict', '--keep-vars'];
export const uploadFlags = source => ['--tag', source, '--keep-vars'];

function runWrangler(target, scratch, additions = {}, flags = []) {
  const binary = new URL('./node_modules/wrangler/bin/wrangler.js', import.meta.url);
  const env = {
    PATH: process.env.PATH, HOME: scratch, CI: 'true', WRANGLER_SEND_METRICS: 'false',
    XDG_CONFIG_HOME: scratch, XDG_CACHE_HOME: scratch, WRANGLER_LOG_PATH: join(scratch, 'wrangler.log'), ...additions,
  };
  const run = spawnSync(process.execPath, [binary.pathname, 'versions', 'upload', '--name', WORKER,
    '--config', 'wrangler.jsonc', '--no-bundle', '--upload-source-maps=false', '--outdir', join(scratch, 'bundle'), ...flags],
  { cwd: target, env, stdio: 'ignore', timeout: 5 * 60_000 });
  if (run.status !== 0) throw new StepError(flags.includes('--dry-run') ? 'dry-run' : 'upload', 'Wrangler não concluiu (código de saída)', run.status ?? undefined);
}

async function publish(env, target, scratch) {
  checkCredential(env);
  const { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account, SITE_SOURCE_SHA: source } = env;
  gate(sha.test(source), 'publish', 'SHA da fonte: formato');
  const cf = async (path, body, label) => {
    const answer = await request(`https://api.cloudflare.com/client/v4/accounts/${account}${path}`, token,
      { 'Content-Type': 'application/json' }, body, label);
    gate(answer.success === true && answer.result, label, 'resposta sem sucesso ou sem resultado');
    return answer.result;
  };
  const worker = `/workers/scripts/${WORKER}`;
  const authorized = await cf('/tokens/verify', undefined, 'tokens/verify');
  gate(authorized.status === 'active', 'tokens/verify', 'status do token diferente de active');
  gate(authorized.id === env.APPROVED_TOKEN_ID, 'tokens/verify', 'id do token diferente do cadastro');
  let previous;
  const checkLive = async phase => {
    const [meta, preview, active, service] = await Promise.all([
      cf(`/workers/workers/${WORKER}`, undefined, `checkLive ${phase}: worker`),
      cf(`${worker}/subdomain`, undefined, `checkLive ${phase}: subdomain`),
      cf(`${worker}/deployments`, undefined, `checkLive ${phase}: deployments`),
      cf(`/workers/services/${WORKER}`, undefined, `checkLive ${phase}: service`),
    ]);
    return checkDestination(meta, preview, active, service, previous);
  };
  previous = await checkLive('antes do upload');
  await checkTip(env, 'github: main antes do upload');
  const output = join(scratch, 'wrangler.jsonl');
  runWrangler(target, scratch, { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token, WRANGLER_OUTPUT_FILE_PATH: output },
    uploadFlags(source));
  verify(target, env.EXPECTED_DIGEST);
  const version = uploadedVersion(readFileSync(output, 'utf8'), previous);
  const uploaded = await cf(`${worker}/versions/${version}`, undefined, 'upload: leitura da versão');
  gate(uploaded.id === version && uploaded.annotations?.['workers/tag'] === source, 'upload', 'versão enviada não comprovada para o Worker');
  await checkLive('depois do upload');
  await checkTip(env, 'github: main antes da promoção');
  const result = await cf(`${worker}/deployments`, {
    strategy: 'percentage', versions: [{ version_id: version, percentage: 100 }],
    annotations: { 'workers/message': `Publicação estática ${source}` },
  }, 'promoção');
  gate(uuid.test(result.id), 'promoção', 'campo id não confirmado; confira o histórico antes de repetir');
  const deployment = await cf(`${worker}/deployments/${result.id}`, undefined, 'promoção: leitura do deployment');
  promotionProof(deployment, result.id, version);
  console.log(`Worker ${WORKER}: fonte ${source}, versão ${version}, anterior ${previous}, deployment ${result.id}.`);
}

async function mainCommand([operation, first, second], env) {
  if (operation === 'build') {
    const digest = build(first, second, env.SITE_SOURCE_SHA);
    writeFileSync(env.GITHUB_OUTPUT, `digest=${digest}\n`, { flag: 'a' });
  } else if (operation === 'scan') {
    scanContent(first, env.SITE_CONTENT_DENYLIST);
    console.log('Scanner de publicação aprovado.');
  } else if (operation === 'verify') {
    verify(first, env.EXPECTED_DIGEST);
  } else if (operation === 'protection') {
    checkTrigger(env, JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8')));
    await protection(env, first, second === 'attested');
  } else if (operation === 'dry-run' || operation === 'publish') {
    const scratch = mkdtempSync(join(env.RUNNER_TEMP, 'site-wrangler-'));
    try {
      verify(first, env.EXPECTED_DIGEST);
      if (operation === 'dry-run') {
        runWrangler(first, scratch, {}, dryRunFlags);
        verify(first, env.EXPECTED_DIGEST);
        console.log('Wrangler dry-run aprovado.');
      } else {
        await publish(env, first, scratch);
      }
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  } else {
    throw new Error('Operação desconhecida.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  mainCommand(process.argv.slice(2), process.env).catch(error => {
    console.error(`Falha em ${['build', 'scan', 'verify', 'protection', 'dry-run', 'publish'].includes(process.argv[2]) ? process.argv[2] : 'operação desconhecida'}; detalhes omitidos por segurança.${failureDetail(error)}`);
    process.exitCode = 1;
  });
}

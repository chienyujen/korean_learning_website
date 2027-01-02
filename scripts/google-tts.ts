import { createSign } from 'node:crypto';
import { readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const tokenUrl = 'https://oauth2.googleapis.com/token';
const apiUrl = 'https://texttospeech.googleapis.com/v1';

export const SLOW_RATE = 0.7;

export interface Voice {
  name: string;
  ssmlGender: string;
}

interface Credentials {
  type?: string;
  client_email?: string;
  private_key?: string;
  project_id?: string;
}

export function chirpVoice(name: string): string {
  return `ko-KR-Chirp3-HD-${name}`;
}

function findCredentialFile(location: string): string {
  let path: string;
  try {
    path = realpathSync(resolve(location));
  } catch {
    throw new Error('找不到 GOOGLE_APPLICATION_CREDENTIALS 指定的憑證位置。');
  }
  const fromRepo = relative(realpathSync(repoRoot), path);
  if (fromRepo !== '..' && !fromRepo.startsWith(`..${sep}`) && !isAbsolute(fromRepo)) {
    throw new Error('請把憑證放在儲存庫以外的位置。');
  }
  if (!statSync(path).isDirectory()) return path;
  const files = readdirSync(path).filter((file) => file.toLowerCase().endsWith('.json'));
  if (files.length !== 1) throw new Error('憑證資料夾內必須剛好有一個 JSON 檔，或請直接指定檔案。');
  return findCredentialFile(join(path, files[0]));
}

function readCredentials(location: string | undefined): Credentials {
  if (!location) throw new Error('請設定 GOOGLE_APPLICATION_CREDENTIALS，指向服務帳戶的 JSON 金鑰。');
  const text = readFileSync(findCredentialFile(location), 'utf8');
  let credentials: Credentials;
  try {
    credentials = JSON.parse(text);
  } catch {
    // The parser's own message can quote file contents.
    throw new Error('憑證檔不是有效的 JSON。');
  }
  if (credentials?.type !== 'service_account' || !credentials.client_email || !credentials.private_key) {
    throw new Error('憑證檔必須是服務帳戶的 JSON 金鑰。');
  }
  return credentials;
}

function encode(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

async function requestToken(credentials: Credentials): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({
    iss: credentials.client_email,
    scope: 'https://www.googleapis.com/auth/cloud-platform',
    aud: tokenUrl,
    iat: now,
    exp: now + 3600,
  })}`;
  let signature: string;
  try {
    signature = createSign('RSA-SHA256').update(unsigned).sign(credentials.private_key!, 'base64url');
  } catch {
    throw new Error('無法使用憑證檔中的私鑰。');
  }
  const response = await fetch(tokenUrl, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsigned}.${signature}`,
    }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.access_token) {
    throw new Error(`Google 驗證失敗（${response.status}）：${body.error_description ?? body.error ?? '未知錯誤'}`);
  }
  return body.access_token;
}

export async function connectTts(location = process.env.GOOGLE_APPLICATION_CREDENTIALS, project = process.env.GOOGLE_CLOUD_PROJECT) {
  const credentials = readCredentials(location);
  if (project && credentials.project_id !== project) {
    throw new Error('憑證所屬的專案與 GOOGLE_CLOUD_PROJECT 不符。');
  }
  const token = await requestToken(credentials);

  async function call(path: string, payload?: object) {
    const send = () => fetch(`${apiUrl}/${path}`, {
      method: payload ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: payload ? JSON.stringify(payload) : undefined,
    });
    let response = await send();
    // Quotas reset per minute, so wait long enough for the window to pass.
    for (let attempt = 1; attempt <= 6 && (response.status === 429 || response.status >= 500); attempt++) {
      await new Promise((done) => setTimeout(done, attempt * 5000));
      response = await send();
    }
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(`Text-to-Speech 呼叫失敗（${response.status}）：${body.error?.message ?? '未知錯誤'}`);
    }
    return body;
  }

  return {
    async listVoices(): Promise<Voice[]> {
      return (await call('voices?languageCode=ko-KR')).voices ?? [];
    },
    async synthesize(text: string, voice: string, speakingRate = 1): Promise<Buffer> {
      const body = await call('text:synthesize', {
        input: { text },
        voice: { languageCode: 'ko-KR', name: voice },
        audioConfig: { audioEncoding: 'MP3', speakingRate },
      });
      if (!body.audioContent) throw new Error(`沒有收到音訊：${voice}`);
      return Buffer.from(body.audioContent, 'base64');
    },
  };
}

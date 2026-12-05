// 哔哩哔哩 VIP 解锁 · Egern 版
// 由 Surge 版模块移植：原版把请求体交给云端服务改写，这里用 Egern 的脚本接口做同一件事
const WORKER = 'https://bl-premium-proxy.iwanderskye.workers.dev/v1/playviewunite';
const B64C = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function b64encode(u8) {
  let out = '';
  const len = u8.length;
  let i = 0;
  for (; i + 2 < len; i += 3) {
    const n = (u8[i] << 16) | (u8[i + 1] << 8) | u8[i + 2];
    out += B64C[(n >> 18) & 63] + B64C[(n >> 12) & 63] + B64C[(n >> 6) & 63] + B64C[n & 63];
  }
  const rest = len - i;
  if (rest === 1) {
    const n = u8[i] << 16;
    out += B64C[(n >> 18) & 63] + B64C[(n >> 12) & 63] + '==';
  } else if (rest === 2) {
    const n = (u8[i] << 16) | (u8[i + 1] << 8);
    out += B64C[(n >> 18) & 63] + B64C[(n >> 12) & 63] + B64C[(n >> 6) & 63] + '=';
  }
  return out;
}

function b64decode(str) {
  const clean = String(str).replace(/[^A-Za-z0-9+/]/g, '');
  const len = clean.length;
  const out = new Uint8Array((len * 3) >> 2);
  let p = 0, buf = 0, bits = 0;
  for (let i = 0; i < len; i++) {
    const v = B64C.indexOf(clean[i]);
    if (v < 0) continue;
    buf = (buf << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[p++] = (buf >> bits) & 0xff;
    }
  }
  return out.subarray(0, p);
}

export default async function (ctx) {
  try {
    const req = ctx.request;
    if (!req) return;
    const headers = req.headers;

    // 只处理哔哩哔哩 App 自己发出的请求
    const ua = String(headers.get('user-agent') || '');
    if (ua.indexOf('bili-universal/') !== 0) return;

    const uid = String(headers.get('x-bili-mid') || '').trim();
    if (!/^[0-9]+$/.test(uid)) return;

    const ab = await req.arrayBuffer();
    if (!ab || ab.byteLength === 0) return;
    const raw = new Uint8Array(ab);

    // target = 主机名 + 路径
    const m = /^https?:\/\/([^\/?#]+)([^?#]*)/.exec(String(req.url));
    if (!m) return;
    const target = m[1] + m[2];

    const postHeaders = { 'content-type': 'application/json; charset=utf-8' };
    const dev = headers.get('x-bili-device-bin');
    if (dev) postHeaders['x-bili-device-bin'] = String(dev);

    const resp = await ctx.http.post(WORKER, {
      headers: postHeaders,
      body: JSON.stringify({
        version: 1,
        uid: uid,
        target: target,
        body: b64encode(raw),
        bodyEncoding: 'base64',
      }),
      timeout: 20000,
    });

    if (!resp || resp.status !== 200) return;
    const data = await resp.json();
    if (!data || data.ok !== true || !data.body) return;

    const out = b64decode(data.body);
    if (!out || out.length < 1) return;

    return { body: out };
  } catch (e) {
    return;
  }
}

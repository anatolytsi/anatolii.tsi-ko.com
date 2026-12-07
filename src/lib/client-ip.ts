import net from 'net';
import type { IncomingHttpHeaders } from 'http';
import { processState } from '@/lib/process-state';

export const normalizeIp = (ip: string): string => {
  const lower = ip.trim().toLowerCase();
  return lower.startsWith('::ffff:') && net.isIPv4(lower.slice(7)) ? lower.slice(7) : lower;
};

type ProxyState = { list: net.BlockList | null };
const proxyState = () => processState<ProxyState>('clientIpProxies', () => ({ list: null }));

const loadTrustedProxies = (): net.BlockList => {
  const state = proxyState();
  if (state.list) return state.list;
  const list = new net.BlockList();
  for (const raw of (process.env.TRUSTED_PROXY_IPS || '').split(',')) {
    const entry = raw.trim();
    if (!entry) continue;
    try {
      const [addr, prefix] = entry.split('/');
      const normalized = normalizeIp(addr);
      const family = net.isIP(normalized);
      if (!family) throw new Error('invalid address');
      const type = family === 4 ? 'ipv4' : 'ipv6';
      if (prefix === undefined) list.addAddress(normalized, type);
      else list.addSubnet(normalized, Number(prefix), type);
    } catch {
      console.error(`TRUSTED_PROXY_IPS: ignoring invalid entry "${entry.slice(0, 64)}"`);
    }
  }
  state.list = list;
  return list;
};

export const resetTrustedProxiesForTests = () => {
  proxyState().list = null;
};

const isTrusted = (ip: string): boolean => {
  const family = net.isIP(ip);
  if (!family) return false;
  return loadTrustedProxies().check(ip, family === 4 ? 'ipv4' : 'ipv6');
};

export const getClientIp = (req: { socket?: { remoteAddress?: string }; headers: IncomingHttpHeaders }): string => {
  const raw = req.socket?.remoteAddress;
  const socketIp = raw ? normalizeIp(raw) : 'unknown';
  if (socketIp !== 'unknown' && isTrusted(socketIp)) {
    const header = req.headers['x-real-ip'];
    if (typeof header === 'string' && net.isIP(header.trim())) return normalizeIp(header);
  }
  return socketIp;
};

export const rateLimitKey = (ip: string): string => {
  if (net.isIPv6(ip)) {
    const [head, tail = ''] = ip.split('::');
    const headParts = head ? head.split(':') : [];
    const tailParts = tail ? tail.split(':') : [];
    const missing = ip.includes('::') ? 8 - headParts.length - tailParts.length : 0;
    const full = [...headParts, ...Array(Math.max(missing, 0)).fill('0'), ...tailParts];
    return `${full.slice(0, 4).map((h) => parseInt(h || '0', 16).toString(16)).join(':')}::/64`;
  }
  return ip;
};

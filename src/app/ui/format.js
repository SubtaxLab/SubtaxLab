import { formatEther, parseEther } from 'viem';

export function eth(wei) {
  let val = 0n;
  try {
    val = typeof wei === 'bigint' ? wei : BigInt(wei || 0);
  } catch {
    val = 0n;
  }
  const neg = val < 0n;
  const abs = neg ? -val : val;
  const full = formatEther(abs);
  const [intPart, decPart = ''] = full.split('.');
  const padded = decPart.padEnd(4, '0').slice(0, 4);
  let trimmed = padded.replace(/0+$/, '');
  if (trimmed.length < 2) trimmed = padded.slice(0, 2);
  const intFormatted = BigInt(intPart).toLocaleString('en-US');
  return `${neg ? '-' : ''}${intFormatted}.${trimmed} ETH`;
}

export function ethToWei(str) {
  try {
    const clean = String(str ?? '').trim();
    if (!clean) return 0n;
    return parseEther(clean);
  } catch {
    return null;
  }
}

export function weiToInputStr(weiLike, fallback = '0.01') {
  try {
    const val = typeof weiLike === 'bigint' ? weiLike : BigInt(weiLike || 0);
    const full = formatEther(val);
    return full.includes('.') ? full.replace(/\.?0+$/, '') : full;
  } catch {
    return fallback;
  }
}

export function downloadFile(filename, data, mime = 'application/octet-stream') {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function bytes(n) {
  const val = Number(n) || 0;
  if (val < 1024) return `${val} B`;
  if (val < 1024 * 1024) return `${(val / 1024).toFixed(1)} KB`;
  if (val < 1024 * 1024 * 1024) return `${(val / (1024 * 1024)).toFixed(1)} MB`;
  return `${(val / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function shortId(id) {
  const str = String(id || '');
  if (str.length <= 10) return str;
  return `${str.slice(0, 8)}…${str.slice(-2)}`;
}

export function shortAddr(addr) {
  const str = String(addr || '');
  if (str.length <= 12) return str;
  return `${str.slice(0, 6)}…${str.slice(-4)}`;
}

export function relTime(dateInput) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
  if (Number.isNaN(diffSec)) return '';
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function dateTime(dateInput) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  const day = String(d.getDate()).padStart(2, '0');
  const month = d.toLocaleString('en-US', { month: 'short' });
  const year = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${day} ${month} ${year}, ${hh}:${mm}`;
}

export function duration(ms) {
  const totalSec = Math.max(0, Math.round((Number(ms) || 0) / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${secs}s`;
}

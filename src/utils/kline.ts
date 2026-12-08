import Axios from 'axios';
import * as Buffer from 'buffer';
import { MarkdownString } from 'vscode';
import Log from '../shared/log';
import { randHeader } from '../shared/utils';

export type KlinePeriod = 'min' | '5' | '10' | '30' | 'd' | 'w' | 'm' | 'y';

export const PERIOD_LABELS: Array<{ key: KlinePeriod; label: string }> = [
  { key: 'min', label: '分时' },
  { key: '5', label: '5分' },
  { key: '10', label: '10分' },
  { key: '30', label: '30分' },
  { key: 'd', label: '日' },
  { key: 'w', label: '周' },
  { key: 'm', label: '月' },
  { key: 'y', label: '年' },
];

export interface KlineBar {
  t: string;
  o: number;
  c: number;
  h: number;
  l: number;
  v: number;
  a: number;
}

export interface KlineData {
  bars: Array<KlineBar>;
  preClose: number;
  /** 分时为 true 时主图画折线而非蜡烛 */
  isMin: boolean;
}

const TTL = 60 * 1000;
const svgCache = new Map<string, { ts: number; svg: string }>();

/** 东财 secid：A股/港股/美股/板块 */
function secidFor(code: string): string | undefined {
  const c = code.toLowerCase();
  if (/^sh/.test(c)) return `1.${c.slice(2)}`;
  if (/^(sz|bj)/.test(c)) return `0.${c.slice(2)}`;
  if (/^hk\d+$/.test(c)) return `116.${c.slice(2)}`;
  if (/^bk/.test(c)) return `90.${c.toUpperCase()}`;
  if (/^usr_/.test(c)) return `105.${c.slice(4)}`;
  if (/^gb_/.test(c)) return `106.${c.slice(3)}`;
  return undefined;
}

function avg(values: Array<number>, n: number): Array<number | null> {
  const out: Array<number | null> = [];
  let sum = 0;
  values.forEach((v, i) => {
    sum += v;
    if (i >= n) sum -= values[i - n];
    out.push(i >= n - 1 ? sum / n : null);
  });
  return out;
}

function ema(values: Array<number>, n: number): Array<number> {
  const k = 2 / (n + 1);
  const out: Array<number> = [];
  let prev = values[0];
  values.forEach((v, i) => {
    prev = i === 0 ? v : v * k + prev * (1 - k);
    out.push(prev);
  });
  return out;
}

function computeMACD(closes: Array<number>) {
  const ema12 = ema(closes, 12);
  const ema26 = ema(closes, 26);
  const dif = closes.map((_, i) => ema12[i] - ema26[i]);
  const dea = ema(dif, 9);
  const hist = dif.map((d, i) => 2 * (d - dea[i]));
  return { dif, dea, hist };
}

/** 腾讯分钟线（分时），preClose 由调用方传入 */
async function fetchMinTrend(code: string, yestclose: number): Promise<KlineData | undefined> {
  try {
    const resp = await Axios.get('https://web.ifzq.gtimg.cn/appstock/app/minute/query', {
      params: { code },
      headers: randHeader(),
    });
    const rows = resp?.data?.data?.[code]?.data?.data || [];
    const bars = rows
      .map((row: string) => {
        const parts = row.split(' ');
        return { t: parts[0], o: Number(parts[1]), c: Number(parts[1]), h: Number(parts[1]), l: Number(parts[1]), v: Number(parts[2] || 0), a: Number(parts[3] || 0) };
      })
      .filter((b: KlineBar) => b.c > 0);
    if (!bars.length) return undefined;
    return { bars, preClose: yestclose || bars[0].c, isMin: true };
  } catch (err) {
    Log.error(`fetchMinTrend ${code} error: ${err}`);
    return undefined;
  }
}

/** 东财 K 线（分钟/日/周/月/年），失败回退腾讯 fqkline */
async function fetchKlineE(code: string, period: KlinePeriod, lmt = 90): Promise<KlineData | undefined> {
  const kltMap: Record<string, string> = { '5': '5', '10': '10', '30': '30', d: '101', w: '102', m: '103', y: '104' };
  const klt = kltMap[period];
  const secid = secidFor(code);
  if (!klt || !secid) return undefined;
  try {
    const resp = await Axios.get('https://push2his.eastmoney.com/api/qt/stock/kline/get', {
      params: {
        secid,
        klt,
        fqt: 1,
        fields1: 'f1,f2,f3,f4,f5,f6',
        fields2: 'f51,f52,f53,f54,f55,f56,f57',
        end: '20500101',
        lmt,
      },
      headers: { ...randHeader(), Referer: 'https://quote.eastmoney.com/' },
    });
    const klines: Array<string> = resp?.data?.data?.klines || [];
    const bars = klines.map((row: string) => {
      const f = row.split(',');
      return { t: f[0], o: Number(f[1]), c: Number(f[2]), h: Number(f[3]), l: Number(f[4]), v: Number(f[5]), a: Number(f[6]) };
    });
    if (!bars.length) return undefined;
    return { bars, preClose: bars[bars.length - 2]?.c || bars[0].o, isMin: false };
  } catch (err) {
    Log.error(`fetchKlineE ${code} ${period} error: ${err}`);
    return undefined;
  }
}

/** 腾讯 fqkline 回退（日/周/月；成交额用 收盘×成交量 估算） */
async function fetchKlineT(code: string, period: KlinePeriod, lmt = 90): Promise<KlineData | undefined> {
  const pMap: Record<string, string> = { d: 'day', w: 'week', m: 'month' };
  const p = pMap[period];
  if (!p) return undefined;
  try {
    const resp = await Axios.get('https://web.ifzq.gtimg.cn/appstock/app/fqkline/get', {
      params: { param: `${code},${p},,,${lmt},qfq` },
      headers: randHeader(),
    });
    const rows = resp?.data?.data?.[code]?.[p] || resp?.data?.data?.[code]?.[`qfq${p}`] || [];
    const bars = rows
      .map((row: Array<any>) => {
        const o = Number(row[1]);
        const c = Number(row[2]);
        const h = Number(row[3]);
        const l = Number(row[4]);
        const v = Number(row[5] || 0);
        return { t: row[0], o, c, h, l, v, a: Number((c * v).toFixed(2)) };
      })
      .filter((b: KlineBar) => b.c > 0);
    if (!bars.length) return undefined;
    return { bars, preClose: bars[bars.length - 2]?.c || bars[0].o, isMin: false };
  } catch (err) {
    Log.error(`fetchKlineT ${code} ${period} error: ${err}`);
    return undefined;
  }
}

export async function fetchKline(code: string, period: KlinePeriod, yestclose?: number): Promise<KlineData | undefined> {
  if (period === 'min') {
    const d = await fetchMinTrend(code, Number(yestclose || 0));
    if (d) return d;
    const e = await fetchKlineE(code, '5', 48);
    return e;
  }
  const e = await fetchKlineE(code, period);
  if (e) return e;
  const t = await fetchKlineT(code, period);
  return t;
}

const W = 540;
const MAIN_H = 220;
const SUB_H = 74;
const PAD_R = 56;

function fmt(n: number): string {
  return Number(n.toFixed(2)).toLocaleString('en-US');
}

/** 渲染 主K线(MA5/10/20) + MACD + 成交额 三段合成 SVG */
function renderKlineSvg(data: KlineData): string {
  const bars = data.bars.slice(data.isMin ? -240 : -60);
  if (bars.length < 2) return '';
  const closes = bars.map((b) => b.c);
  const ma5 = avg(closes, 5);
  const ma10 = avg(closes, 10);
  const ma20 = avg(closes, 20);
  const { dif, dea, hist } = computeMACD(bars.map((b) => b.c));
  const hi = Math.max(...bars.map((b) => b.h), ...ma5.filter((v): v is number => !!v));
  const lo = Math.min(...bars.map((b) => b.l), ...ma5.filter((v): v is number => !!v));
  const chartW = W - PAD_R;
  const step = chartW / bars.length;
  const y = (v: number, top: number, h: number, max: number, min: number) =>
    top + h - ((h - 6) * (v - min)) / (max - min || 1);
  const line = (vals: Array<number | null>, top: number, h: number, max: number, min: number) =>
    vals
      .map((v, i) => (v === null ? null : `${(i * step + step / 2).toFixed(1)},${y(v, top, h, max, min).toFixed(1)}`))
      .filter(Boolean)
      .join(' ');
  const candles = bars
    .map((b, i) => {
      const cx = (i * step + step / 2).toFixed(1);
      const up = b.c >= b.o;
      const color = up ? '#e05252' : '#3daf6e';
      const top = y(Math.max(b.o, b.c), 8, MAIN_H, hi, lo).toFixed(1);
      const bot = y(Math.min(b.o, b.c), 8, MAIN_H, hi, lo).toFixed(1);
      const bodyH = Math.max(Math.abs(Number(bot) - Number(top)), 1).toFixed(1);
      return `<line x1="${cx}" y1="${y(b.h, 8, MAIN_H, hi, lo).toFixed(1)}" x2="${cx}" y2="${y(b.l, 8, MAIN_H, hi, lo).toFixed(1)}" stroke="${color}" stroke-width="0.8"/><rect x="${(Number(cx) - Math.max(step * 0.32, 1)).toFixed(1)}" y="${top}" width="${Math.max(step * 0.64, 1.5).toFixed(1)}" height="${bodyH}" fill="${up ? 'none' : color}" stroke="${color}" stroke-width="0.8"/>`;
    })
    .join('');
  const minLine =
    data.isMin && data.preClose
      ? `<line x1="0" y1="${y(data.preClose, 8, MAIN_H, hi, lo).toFixed(1)}" x2="${chartW}" y2="${y(data.preClose, 8, MAIN_H, hi, lo).toFixed(1)}" stroke="#888" stroke-dasharray="3,3" stroke-width="0.8"/>`
      : '';
  const maColors = ['#f5a623', '#4fc3f7', '#c792ea'];
  const maLines = [ma5, ma10, ma20]
    .map((ma, idx) => `<polyline fill="none" stroke="${maColors[idx]}" stroke-width="1" points="${line(ma, 8, MAIN_H, hi, lo)}"/>`)
    .join('');
  const macdMax = Math.max(...hist.map(Math.abs), ...dif, ...dea, 0.001);
  const macdBars = hist
    .map((v, i) => {
      const h = (Math.abs(v) / macdMax) * (SUB_H / 2 - 4);
      const cy = y(0, MAIN_H + 14, SUB_H, macdMax, -macdMax);
      const yy = v >= 0 ? cy - h : cy;
      return `<rect x="${(i * step + step * 0.2).toFixed(1)}" y="${yy.toFixed(1)}" width="${Math.max(step * 0.6, 1).toFixed(1)}" height="${Math.max(h, 0.6).toFixed(1)}" fill="${v >= 0 ? '#e05252' : '#3daf6e'}"/>`;
    })
    .join('');
  const macdLines = [dif, dea]
    .map((s) => `<polyline fill="none" stroke="${s === dif ? '#f5a623' : '#4fc3f7'}" stroke-width="1" points="${line(s, MAIN_H + 14, SUB_H, macdMax, -macdMax)}"/>`)
    .join('');
  const aMax = Math.max(...bars.map((b) => b.a), 1);
  const amountBars = bars
    .map((b, i) => {
      const h = (b.a / aMax) * (SUB_H - 6);
      return `<rect x="${(i * step + step * 0.2).toFixed(1)}" y="${(MAIN_H + SUB_H + 34 - h).toFixed(1)}" width="${Math.max(step * 0.6, 1).toFixed(1)}" height="${Math.max(h, 0.6).toFixed(1)}" fill="${b.c >= b.o ? '#e05252' : '#3daf6e'}" opacity="0.85"/>`;
    })
    .join('');
  const axis = [hi, lo].map((v) => `<text x="${W - PAD_R + 4}" y="${y(v, 8, MAIN_H, hi, lo).toFixed(1) + 3}" font-size="9" fill="#999">${fmt(v)}</text>`).join('');
  const H = MAIN_H + SUB_H * 2 + 48;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="monospace"><rect width="${W}" height="${H}" fill="#1e1e1e"/><text x="4" y="14" font-size="10" fill="#ccc">MA5<span fill="#f5a623"> ${ma5[ma5.length - 1]?.toFixed(2) ?? ''}</span> <tspan fill="#4fc3f7">MA10 ${ma10[ma10.length - 1]?.toFixed(2) ?? ''}</tspan> <tspan fill="#c792ea">MA20 ${ma20[ma20.length - 1]?.toFixed(2) ?? ''}</tspan></text>${candles}${minLine}${maLines}${axis}<line x1="0" y1="${MAIN_H + 6}" x2="${W}" y2="${MAIN_H + 6}" stroke="#333"/><text x="4" y="${MAIN_H + 20}" font-size="10" fill="#f5a623">MACD(12,26,9) DIF ${dif[dif.length - 1].toFixed(2)} DEA ${dea[dea.length - 1].toFixed(2)}</text>${macdBars}${macdLines}<line x1="0" y1="${MAIN_H + SUB_H + 26}" x2="${W}" y2="${MAIN_H + SUB_H + 26}" stroke="#333"/><text x="4" y="${MAIN_H + SUB_H + 40}" font-size="10" fill="#ccc">成交额</text>${amountBars}<text x="${W - PAD_R + 4}" y="${MAIN_H + SUB_H + 44}" font-size="9" fill="#999">${aMax >= 1e8 ? (aMax / 1e8).toFixed(1) + '亿' : (aMax / 1e4).toFixed(1) + '万'}</text></svg>`;
}

/** 获取某周期合成 K 线图（60s 缓存），失败返回 undefined */
export async function getKlineSvg(code: string, period: KlinePeriod, yestclose?: number): Promise<string | undefined> {
  const cacheKey = `${code}_${period}`;
  const cached = svgCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < TTL) {
    return cached.svg;
  }
  const data = await fetchKline(code, period, yestclose);
  if (!data) return undefined;
  try {
    const svg = renderKlineSvg(data);
    if (svg) svgCache.set(cacheKey, { ts: Date.now(), svg });
    return svg || undefined;
  } catch (err) {
    Log.error(`renderKlineSvg ${code} ${period} error: ${err}`);
    return undefined;
  }
}

function svgDataUri(svg: string): string {
  return `data:image/svg+xml;base64,${Buffer.Buffer.from(svg).toString('base64')}`;
}

function periodLinks(code: string, current: KlinePeriod): string {
  return PERIOD_LABELS.map(
    (p) => p.key === current ? `**${p.label}**` : `[${p.label}](command:guanlan.setKlinePeriod?${encodeURIComponent(JSON.stringify([code, p.key]))})`
  ).join('  ');
}

/**
 * 详细版悬浮内容：行情信息在上方 + K线图(MA) + MACD/成交额副图 + 周期切换链接
 */
export function buildRichTooltipMarkdown(
  info: any,
  current: KlinePeriod,
  svg?: string,
  loading = true,
  noChart = false
): MarkdownString {
  const code: string = info.code || '';
  const md = new MarkdownString();
  md.isTrusted = true;
  const lines: Array<string> = [];
  lines.push(`**${info.name ?? ''}**（${code}）${info.turnoverRate ? `  换手率：${info.turnoverRate}%` : ''}`);
  lines.push(`涨跌：${info.updown ?? '-'}   百分比：${info.percent ?? '-'}%`);
  lines.push(`最高：${info.high ?? '-'}   最低：${info.low ?? '-'}   今开：${info.open ?? '-'}   昨收：${info.yestclose ?? '-'}`);
  if (info.volume) lines.push(`成交量：${info.volume}   成交额：${info.amount ?? '-'}`);
  if (info.heldAmount) lines.push(`成本：${info.heldPrice}   持仓：${info.heldAmount}`);
  if (info.f104 !== undefined) lines.push(`上涨：${info.f104}家   下跌：${info.f105}家`);
  lines.push('---');
  if (noChart) {
    lines.push('_板块排行不支持K线图，点击条目查看板块行情页_');
  } else if (svg) {
    lines.push(`![kline](${svgDataUri(svg)})`);
  } else {
    lines.push(loading ? '_K线图加载中，重新悬浮即可显示…_' : '_K线数据加载失败_');
  }
  lines.push(`**周期**  ${periodLinks(code, current)}`);
  lines.push(`[📈 打开交互式K线面板](command:guanlan.openKlinePanel?${encodeURIComponent(JSON.stringify([code, info.name ?? code, info.yestclose ?? 0]))})`);
  md.value = lines.join('\n\n');
  return md;
}

/** 悬浮期间异步刷新图表：填充完成后重新生成 Markdown */
export async function refreshTooltipChart(
  tooltipSetter: (md: MarkdownString) => void,
  info: any,
  period: KlinePeriod
): Promise<void> {
  try {
    const svg = await getKlineSvg(info.code || '', period, Number(info.yestclose || 0));
    tooltipSetter(buildRichTooltipMarkdown(info, period, svg, false));
  } catch (err) {
    Log.error(`refreshTooltipChart error: ${err}`);
  }
}

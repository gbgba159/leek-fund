import Axios from 'axios';
import * as fs from 'fs';
import * as path from 'path';
import { ExtensionContext, Uri } from 'vscode';
import globalState from '../globalState';
import { LeekTreeItem } from '../shared/leekTreeItem';
import Log from '../shared/log';
import { randHeader } from '../shared/utils';

const MINUTE_API = 'https://web.ifzq.gtimg.cn/appstock/app/minute/query';
const ULIST_API = 'https://push2.eastmoney.com/api/qt/ulist.np/get';
const TTL = 60 * 1000;

const trendCache = new Map<string, { ts: number; prices: string[] }>();
const turnoverCache = new Map<string, { ts: number; data: Map<string, string> }>();

/** 东财 secid 映射（换手率批量接口用） */
function toSecid(code: string): string | undefined {
  if (/^sh/.test(code)) return `1.${code.slice(2)}`;
  if (/^(sz|bj)/.test(code)) return `0.${code.slice(2)}`;
  if (/^hk\d+$/.test(code)) return `116.${code.slice(2)}`;
  return undefined;
}

/**
 * 批量获取换手率（东财 ulist 接口，60s 缓存）
 * 支持 A股（sh/sz/bj）与港股（hk），返回 code -> 换手率(%)
 */
export async function fetchTurnoverRates(codes: Array<string>): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const secids: Array<string> = [];
  const orderedCodes: Array<string> = [];
  codes.forEach((code) => {
    const secid = toSecid(code);
    // 去重保持顺序，便于按响应顺序映射回原始 code
    if (secid && !secids.includes(secid)) {
      secids.push(secid);
      orderedCodes.push(code);
    }
  });
  if (!secids.length) {
    return result;
  }
  const key = secids.join(',');
  const cached = turnoverCache.get(key);
  if (cached && Date.now() - cached.ts < TTL) {
    return cached.data;
  }
  try {
    const resp = await Axios.get(ULIST_API, {
      params: { fltt: 2, invt: 2, fields: 'f12,f8', secids: key },
      headers: { ...randHeader(), Referer: 'https://quote.eastmoney.com/' },
    });
    const diff = resp?.data?.data?.diff || [];
    // 注意：响应里的 f12 是不带市场前缀的代码（如 600519），与 info.code（sh600519）不一致，
    // 必须按请求 secids 的顺序映射回原始 code，否则换手率永远查不到
    diff.forEach((item: any, index: number) => {
      const code = orderedCodes[index];
      if (code && item?.f8 !== undefined && item?.f8 !== '-') {
        result.set(code, String(item.f8));
      }
    });
    turnoverCache.set(key, { ts: Date.now(), data: result });
  } catch (err) {
    Log.error(`fetchTurnoverRates error: ${err}`);
  }
  return result;
}

/** 腾讯分钟线（60s 缓存），返回分钟价格序列 */
async function fetchMinutePrices(code: string): Promise<Array<string> | undefined> {
  const cached = trendCache.get(code);
  if (cached && Date.now() - cached.ts < TTL) {
    return cached.prices;
  }
  try {
    const resp = await Axios.get(MINUTE_API, { params: { code }, headers: randHeader() });
    const list = resp?.data?.data?.[code]?.data?.data || [];
    const prices = list
      .map((row: string) => row.split(' ')[1])
      .filter((p: string) => Number(p) > 0);
    trendCache.set(code, { ts: Date.now(), prices });
    return prices;
  } catch (err) {
    Log.error(`fetchMinutePrices ${code} error: ${err}`);
    return undefined;
  }
}

/** 生成 24x24 分时 sparkline SVG（含昨收虚线基准） */
function buildSparklineSvg(prices: Array<string>, yestclose: number, rise: boolean): string {
  const values = prices.map(Number).filter((n) => !isNaN(n) && n > 0);
  if (values.length < 2 || !yestclose) {
    return '';
  }
  const all = values.concat(yestclose);
  const min = Math.min(...all);
  const max = Math.max(...all);
  const span = max - min || 1;
  const top = 4;
  const bottom = 20;
  const left = 1;
  const right = 23;
  const x = (i: number) => left + ((right - left) * i) / (values.length - 1);
  const y = (v: number) => bottom - ((bottom - top) * (v - min)) / span;
  const points = values.map((v, i) => `${x(i).toFixed(2)},${y(v).toFixed(2)}`).join(' ');
  const baseY = y(yestclose).toFixed(2);
  const color = rise ? '#e05252' : '#3daf6e';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><polyline fill="none" stroke="${color}" stroke-width="1.6" points="${points}"/><line x1="${left}" y1="${baseY}" x2="${right}" y2="${baseY}" stroke="#888" stroke-width="0.8" stroke-dasharray="2,2"/></svg>`;
}

/**
 * 行内增强：填充换手率 + 生成个股行内分时小图（受 leek-fund.stockMiniChart 开关控制）
 */
export async function enrichStockData(
  context: ExtensionContext,
  stockList: Array<LeekTreeItem>
): Promise<void> {
  try {
    const codes = stockList.map((s) => s.info.code).filter(Boolean) as Array<string>;
    const turnover = await fetchTurnoverRates(codes);
    stockList.forEach((item) => {
      const rate = turnover.get(item.info.code || '');
      if (rate) {
        (item.info as any).turnoverRate = rate;
        // tooltip 在构造时已生成，填充换手率后需要重建
        item.buildTooltip();
      }
    });
    if (globalState.miniChartSwitch === 1) {
      const dir = path.join(context.globalStorageUri.fsPath, 'mini-chart');
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      await Promise.all(
        stockList.map(async (item) => {
          try {
            const info: any = item.info;
            const code: string = info.code || '';
            if (!/^(sh|sz|bj|hk)/.test(code)) {
              return;
            }
            const prices = await fetchMinutePrices(code);
            const yestclose = Number(info.yestclose);
            if (!prices || prices.length < 2 || !yestclose) {
              return;
            }
            const rise = Number(info.price) >= yestclose;
            const svg = buildSparklineSvg(prices, yestclose, rise);
            if (!svg) {
              return;
            }
            const file = path.join(dir, `${code.replace(/[^\w]/g, '_')}.svg`);
            const stale =
              !fs.existsSync(file) || Date.now() - fs.statSync(file).mtimeMs > TTL;
            if (stale) {
              fs.writeFileSync(file, svg);
            }
            item.iconPath = Uri.file(file);
          } catch (err) {
            Log.error(`buildMiniChart error: ${err}`);
          }
        })
      );
    }
  } catch (err) {
    Log.error(`enrichStockData error: ${err}`);
  }
}

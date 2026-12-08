import Axios from 'axios';
import { decode } from 'iconv-lite';
import { LeekTreeItem } from '../shared/leekTreeItem';
import Log from '../shared/log';
import { randHeader } from '../shared/utils';

const ULIST_API = 'https://push2.eastmoney.com/api/qt/ulist.np/get';
const TTL = 60 * 1000;

const turnoverCache = new Map<string, { ts: number; data: Map<string, string> }>();

/** 东财 secid 映射（换手率批量接口用） */
function toSecid(code: string): string | undefined {
  if (/^sh/.test(code)) return `1.${code.slice(2)}`;
  if (/^(sz|bj)/.test(code)) return `0.${code.slice(2)}`;
  if (/^hk\d+$/.test(code)) return `116.${code.slice(2)}`;
  return undefined;
}

/** 腾讯 qt 批量换手率回退（~ 分隔，字段38 = 换手率%） */
async function fetchTurnoverTencent(codes: Array<string>): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const aCodes = codes.filter((c) => /^(sh|sz|bj)/.test(c));
  if (!aCodes.length) {
    return result;
  }
  try {
    const resp = await Axios.get(`https://qt.gtimg.cn/q=${aCodes.join(',')}`, {
      responseType: 'arraybuffer',
      transformResponse: [(data) => decode(data, 'GBK')],
      headers: randHeader(),
      timeout: 8000,
    });
    resp.data.split(';').forEach((row: string) => {
      const m = row.match(/v_(\w+)=/);
      if (!m) return;
      const fields = row.split('~');
      const rate = fields[38];
      if (rate !== undefined && rate !== '' && Number(rate) >= 0) {
        result.set(m[1], String(rate));
      }
    });
  } catch (err) {
    Log.error(`fetchTurnoverTencent error: ${err}`);
  }
  return result;
}

/**
 * 批量获取换手率（东财 ulist 优先，腾讯 qt 回退，60s 缓存）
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
      timeout: 8000,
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
  // 东财失败/为空时回退腾讯 qt（换手率字段38）
  if (!result.size) {
    const tencent = await fetchTurnoverTencent(codes);
    tencent.forEach((v, k) => result.set(k, v));
  }
  return result;
}

/** 个股扩展信息（市盈率/市值/资金流/行业，60s 缓存） */
const extrasCache = new Map<string, { ts: number; data: Map<string, any> }>();

function toYi(v: any): string | undefined {
  const n = Number(v);
  return Number.isFinite(n) ? (n / 100000000).toFixed(2) : undefined;
}

/** 东财批量获取个股扩展信息（市盈率/市值/主力与超大/大/中/小单净流入/行业） */
export async function fetchStockExtras(codes: Array<string>): Promise<Map<string, any>> {
  const result = new Map<string, any>();
  const orderedCodes: Array<string> = [];
  const secids: Array<string> = [];
  codes.forEach((code) => {
    const secid = toSecid(code);
    if (secid && !secids.includes(secid)) {
      secids.push(secid);
      orderedCodes.push(code);
    }
  });
  if (!secids.length) {
    return result;
  }
  const key = secids.join(',');
  const cached = extrasCache.get(key);
  if (cached && Date.now() - cached.ts < TTL) {
    return cached.data;
  }
  try {
    const resp = await Axios.get(ULIST_API, {
      params: {
        fltt: 2,
        invt: 2,
        fields: 'f12,f9,f20,f21,f62,f66,f72,f78,f84,f100',
        secids: key,
      },
      headers: { ...randHeader(), Referer: 'https://quote.eastmoney.com/' },
      timeout: 8000,
    });
    const diff = resp?.data?.data?.diff || [];
    // 响应按请求 secids 顺序返回，映射回原始 code
    diff.forEach((item: any, index: number) => {
      const code = orderedCodes[index];
      if (!code) return;
      const data: any = {};
      if (item?.f9 && item.f9 !== '-') data.pe = String(item.f9);
      const floatMkt = toYi(item?.f21);
      const totalMkt = toYi(item?.f20);
      if (floatMkt) data.floatMkt = floatMkt;
      if (totalMkt) data.totalMkt = totalMkt;
      const main = toYi(item?.f62);
      if (main) data.mainInflow = main;
      const sup = toYi(item?.f66);
      if (sup) data.superInflow = sup;
      const big = toYi(item?.f72);
      if (big) data.bigInflow = big;
      const mid = toYi(item?.f78);
      if (mid) data.midInflow = mid;
      const small = toYi(item?.f84);
      if (small) data.smallInflow = small;
      if (item?.f100 && item.f100 !== '-') data.industry = String(item.f100);
      if (Object.keys(data).length) {
        result.set(code, data);
      }
    });
    extrasCache.set(key, { ts: Date.now(), data: result });
  } catch (err) {
    Log.error(`fetchStockExtras error: ${err}`);
  }
  // 东财缺失的市盈率/市值用腾讯 qt 兜底（东财值优先）
  const qtExtras = await fetchQtExtras(codes);
  qtExtras.forEach((v, code) => {
    const cur = result.get(code) || {};
    result.set(code, { ...v, ...cur });
  });
  return result;
}

/** 腾讯 qt 批量：市盈率(39)/流通市值(44)/总市值(45) 兜底 */
async function fetchQtExtras(codes: Array<string>): Promise<Map<string, any>> {
  const result = new Map<string, any>();
  const aCodes = codes.filter((c) => /^(sh|sz|bj)/.test(c));
  if (!aCodes.length) {
    return result;
  }
  try {
    const resp = await Axios.get(`https://qt.gtimg.cn/q=${aCodes.join(',')}`, {
      responseType: 'arraybuffer',
      transformResponse: [(data) => decode(data, 'GBK')],
      headers: randHeader(),
      timeout: 8000,
    });
    resp.data.split(';').forEach((row: string) => {
      const m = row.match(/v_(\w+)=/);
      if (!m) return;
      const fields = row.split('~');
      const data: any = {};
      if (fields[39] && fields[39] !== '' && fields[39] !== '-') {
        data.pe = fields[39];
      }
      if (fields[44] && Number(fields[44]) > 0) {
        data.floatMkt = fields[44];
      }
      if (fields[45] && Number(fields[45]) > 0) {
        data.totalMkt = fields[45];
      }
      if (Object.keys(data).length) {
        result.set(m[1], data);
      }
    });
  } catch (err) {
    Log.error(`fetchQtExtras error: ${err}`);
  }
  return result;
}

/**
 * 行内增强：填充换手率并重建 tooltip
 */
export async function enrichStockTurnover(stockList: Array<LeekTreeItem>): Promise<void> {
  try {
    const codes = stockList.map((s) => s.info.code).filter(Boolean) as Array<string>;
    const turnover = await fetchTurnoverRates(codes);
    const extras = await fetchStockExtras(codes);
    stockList.forEach((item) => {
      const rate = turnover.get(item.info.code || '');
      const extra = extras.get(item.info.code || '');
      if (rate) {
        (item.info as any).turnoverRate = rate;
      }
      if (extra) {
        Object.assign(item.info as any, extra);
      }
      // tooltip 在构造时已生成，填充增强信息后需要重建
      if (rate || extra) {
        item.buildTooltip();
      }
    });
  } catch (err) {
    Log.error(`enrichStockTurnover error: ${err}`);
  }
}

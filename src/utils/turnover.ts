import Axios from 'axios';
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

/**
 * 行内增强：填充换手率并重建 tooltip
 */
export async function enrichStockTurnover(stockList: Array<LeekTreeItem>): Promise<void> {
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
  } catch (err) {
    Log.error(`enrichStockTurnover error: ${err}`);
  }
}

import Axios from 'axios';
import { LeekTreeItem } from '../shared/leekTreeItem';
import Log from '../shared/log';
import { randHeader } from '../shared/utils';

const TTL = 10 * 60 * 1000;
const cache = new Map<string, { ts: number; data: any }>();

const STAGE_TITLES: Record<string, string> = {
  '1W': '近1周',
  Y: '近1月',
  '3Y': '近3月',
  '6Y': '近6月',
  '1N': '近1年',
  '2N': '近2年',
  '3N': '近3年',
  Z: '今年来',
  LN: '成立来',
};

/** 拉取单只基金的扩展信息（类型/净值/规模/阶段涨幅+同类排名，10 分钟缓存） */
async function fetchFundExtra(code: string): Promise<any | undefined> {
  const cached = cache.get(code);
  if (cached && Date.now() - cached.ts < TTL) {
    return cached.data;
  }
  const base = 'https://fundmobapi.eastmoney.com/FundMNewApi';
  const common = { deviceid: 'Wap', plat: 'Wap', product: 'EFund', version: '2.0.0' };
  const headers = { ...randHeader(), Referer: 'https://fund.eastmoney.com/' };
  try {
    const [basicResp, periodResp] = await Promise.all([
      Axios.get(`${base}/FundMNBasicInformation`, {
        params: { ...common, FCODE: code },
        headers,
        timeout: 8000,
      }),
      Axios.get(`${base}/FundMNPeriodIncrease`, {
        params: { ...common, FCODE: code },
        headers,
        timeout: 8000,
      }),
    ]);
    const basic = basicResp?.data?.Datas || {};
    const data: any = {};
    if (basic.FTYPE && basic.FTYPE !== '--') {
      data.fundType = String(basic.FTYPE);
    }
    if (basic.DWJZ && basic.DWJZ !== '--') {
      data.nav = String(basic.DWJZ);
    }
    if (basic.LJJZ && basic.LJJZ !== '--') {
      data.accNav = String(basic.LJJZ);
    }
    if (basic.FSRQ && basic.FSRQ !== '--') {
      data.navDate = String(basic.FSRQ);
    }
    if (basic.ENDNAV && basic.ENDNAV !== '--') {
      data.fundScale = String(basic.ENDNAV);
    }
    const periods: Array<any> = periodResp?.data?.Datas || [];
    const stageList = periods
      .filter((p) => p?.syl && p.syl !== '--' && STAGE_TITLES[p.title])
      .map((p) => ({ title: STAGE_TITLES[p.title], syl: String(p.syl), rank: String(p.rank ?? '-'), sc: String(p.sc ?? '-') }));
    if (stageList.length) {
      data.stageList = stageList;
    }
    if (Object.keys(data).length) {
      cache.set(code, { ts: Date.now(), data });
      return data;
    }
  } catch (err) {
    Log.error(`fetchFundExtra ${code} error: ${err}`);
  }
  return undefined;
}

/** 基金列表增强：填充类型/净值/规模/阶段涨幅并重建 tooltip */
export async function enrichFundData(fundList: Array<LeekTreeItem>): Promise<void> {
  try {
    await Promise.all(
      fundList.map(async (item) => {
        const code = item.info.code || '';
        if (!/^\d{6}$/.test(code)) {
          return;
        }
        const extra = await fetchFundExtra(code);
        if (extra) {
          Object.assign(item.info as any, extra);
          item.buildTooltip();
        }
      })
    );
  } catch (err) {
    Log.error(`enrichFundData error: ${err}`);
  }
}

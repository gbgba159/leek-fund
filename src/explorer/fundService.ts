import Axios from 'axios';
import { ExtensionContext } from 'vscode';
import globalState from '../globalState';
import { LeekTreeItem } from '../shared/leekTreeItem';
import {
  caculateEarnings,
  randHeader,
  sortData,
  toFixed,
  events,
  formatDate,
} from '../shared/utils';
import { LeekService } from './leekService';
import { executeStocksRemind } from '../shared/remindNotification';
import { enrichFundData } from '../utils/fundExtra';

const FUND_RANK_API = `http://vip.stock.finance.sina.com.cn/fund_center/data/jsonp.php/IO.XSRV2.CallbackList['hLfu5s99aaIUp7D4']/NetValueReturn_Service.NetValueReturnOpen?page=1&num=40&sort=form_year&asc=0&ccode=&type2=0&type3=`;

export default class FundService extends LeekService {
  private context: ExtensionContext;
  private totalAmount: number; // 总持仓
  private totalProfit: number; // 总收益
  private updateTime: string; // 更新时间
  private amountRefreshCount: number; // 在一个轮询周期内，刷新数据的次数
  private fundCodesSet: Set<string>; // 存储fundCode的集合
  public fundList: Array<LeekTreeItem> = [];
  /** 最近一次成功获取的基金数据（fundcode -> 归一化 item）。
   *  接口偶发限流/网络抖动时会缺失部分基金，用该缓存兜底，避免"暂无数据"闪烁 */
  private static fundDataCache = new Map<string, any>();

  constructor(context: ExtensionContext) {
    super();
    this.context = context;
    this.totalAmount = 0;
    this.totalProfit = 0;
    this.updateTime = '';
    this.amountRefreshCount = 0;
    this.fundCodesSet = new Set();
  }

  setFundList(fundList: Array<LeekTreeItem>) {
    fundList.forEach((fund) => {
      let hasInserted = false;
      for (let index = 0; index < this.fundList.length; index++) {
        if (this.fundList[index].info?.code === fund.info?.code) {
          this.fundList.splice(index, 1, fund);
          hasInserted = true;
          break;
        }
      }
      if (!hasInserted) {
        this.fundList.push(fund);
        hasInserted = true;
      }
    });
  }

  async getData(
    fundCodes: Array<string>,
    order: number,
    groupId: string
  ): Promise<Array<LeekTreeItem>> {
    if (!fundCodes.length) {
      return [];
    }
    // console.log('fetching fund data……');
    try {
      const groupIndex: number = parseInt(groupId.replace('fundGroup_', ''));
      this.amountRefreshCount = groupIndex === 0 ? 0 : this.amountRefreshCount;
      if (this.amountRefreshCount === 0) {
        this.totalAmount = 0;
        this.totalProfit = 0;
        this.updateTime = '';
        this.fundCodesSet.clear();
      }

      // 批量拉取基金信息（原 fundgz JSONP 接口已下线，改用天天基金移动接口）
      let fundInfos: Array<any> = [];
      try {
        fundInfos = await FundService.qryFundInfos(fundCodes);
      } catch (err) {
        console.error('qryFundInfos error:', err);
      }
      // 接口偶发限流/网络抖动会导致部分基金缺失：
      // 1) 本轮拉取成功的写入缓存；2) 缺失的优先用最近一次成功数据兜底；3) 从未成功过的才显示"暂无数据"
      fundInfos = fundInfos.map((item: any) => {
        if (item && item.dwjz && item.dwjz !== '--') {
          FundService.fundDataCache.set(item.fundcode, item);
          return item;
        }
        return FundService.fundDataCache.get(item?.fundcode) || item;
      });
      // 整次请求失败时构造占位项继续走渲染流程：
      // 下方会用"上一轮已渲染的树节点"兜底替换占位，杜绝轮询期间"暂无数据"闪烁；从未成功过的才真正显示占位
      if (!fundInfos.length) {
        fundInfos = fundCodes.map((code: string) => ({
          fundcode: code,
          name: `${code}暂无数据`,
          gszzl: '--',
          dwjz: '--',
          jzrq: '',
          gsz: '--',
          gztime: '',
        }));
      }
      const fundAmountObj: any = globalState.fundAmount;
      const keyLength = Object.keys(fundAmountObj).length;
      const data = fundInfos.map((item: any) => {
        const {
          name: SHORTNAME,
          fundcode: FCODE,
          gsz: GSZ,
          gztime: GZTIME,
          gszzl: GSZZL,
          dwjz: NAV,
          jzrq: PDATE,
        } = item;
        const time = GZTIME?.substr(0, 10);
        const isUpdated = PDATE?.substr(0, 10) === time; // 判断闭市的时候
        let earnings = 0;
        let amount = 0;
        let unitPrice = 0;
        let earningPercent = 0;
        let profitPercent = 0;
        let priceDate = '';
        // 不填写的时候不计算
        if (keyLength && GSZ !== '--') {
          amount = fundAmountObj[FCODE]?.amount || 0;
          unitPrice = fundAmountObj[FCODE]?.unitPrice || 0;
          priceDate = fundAmountObj[FCODE]?.priceDate || '';
          const price = fundAmountObj[FCODE]?.price || 0;
          const yestEarnings = fundAmountObj[FCODE]?.earnings || 0;
          const latestProfit = caculateEarnings(amount, price, GSZ);
          // 闭市的时候显示上一次盈亏
          earnings = amount === 0 ? 0 : isUpdated ? yestEarnings : latestProfit;
          profitPercent = (price - unitPrice) / unitPrice;
          // 收益率
          earningPercent = toFixed(profitPercent, 2, 100);
        }

        const obj = {
          id: `${groupId}_${FCODE}`,
          name: SHORTNAME,
          code: FCODE,
          price: GSZ, // 今日估值
          percent: isNaN(Number(GSZZL)) ? '0' : GSZZL, // 当日涨跌幅度没有的话取0
          yestpercent: '0', // 新接口已经没有昨日涨跌幅度
          yestclose: NAV, // 昨日净值
          showLabel: this.showLabel,
          earnings: toFixed(earnings), // 盈亏
          isUpdated,
          amount, // 持仓金额
          unitPrice, // 成本价
          priceDate,
          earningPercent, // 收益率
          t2: GSZZL === '--' ? true : false, // 海外基金t2
          time: GSZZL === '--' ? PDATE : GZTIME, // 更新时间
          showEarnings: keyLength > 0 && amount !== 0,
          yestPriceDate: PDATE,
        };
        return new LeekTreeItem(obj, this.context);
      });

      // 终极兜底：本轮拿不到数据的基金（占位节点）直接沿用上一轮已渲染的树节点，
      // 保证只要成功展示过一次，自动轮询期间就不会再闪"暂无数据"
      const prevItemByCode = new Map<string, LeekTreeItem>();
      this.fundList.forEach((prev: LeekTreeItem) => {
        if (prev?.info?.code) {
          prevItemByCode.set(prev.info.code, prev);
        }
      });
      const finalData = data.map((treeItem: LeekTreeItem) => {
        const info: any = treeItem.info;
        if (!(info.name || '').endsWith('暂无数据')) {
          return treeItem;
        }
        return prevItemByCode.get(info.code) || treeItem;
      });

      // 收益统计放在兜底替换之后：占位项已被上一轮节点替换，收益栏不会再被瞬间拉低
      finalData.forEach((treeItem: LeekTreeItem) => {
        const info: any = treeItem.info;
        this.updateTime = info.time || this.updateTime;
        if (!this.fundCodesSet.has(info.code)) {
          this.fundCodesSet.add(info.code);
          this.totalAmount += info.amount || 0;
          this.totalProfit += info.earnings || 0;
        }
      });

      const fundList = sortData(finalData, order);
      // 基金增强：类型/净值/规模/阶段涨幅+同类排名
      await enrichFundData(fundList);
      executeStocksRemind(fundList, this.fundList);
      const oldFundList = this.fundList;
      this.setFundList(fundList);
      events.emit('fundListUpdate', this.fundList, oldFundList);

      this.amountRefreshCount++;
      if (this.amountRefreshCount === globalState.fundLists.length) {
        events.emit('updateBar:profit-refresh', {
          fundProfit: toFixed(this.totalProfit),
          fundAmount: toFixed(this.totalAmount),
          fundProfitPercent: toFixed(this.totalProfit / this.totalAmount, 2, 100),
          priceDate: formatDate(this.updateTime),
        });
      }

      return fundList;
    } catch (err) {
      console.log(err);
      return [];
    }
  }

  /**
   * 批量获取基金信息（带一次重试）
   *
   * 原接口 `fundgz.1234567.com.cn/js/{code}.js` 的 JSONP 已下线（返回东方财富 404 页面），
   * 现改用天天基金移动接口 FundMNFInfo，一次请求整组基金。
   * - 网络抖动/接口限流会造成偶发失败或返回不完整（表现为"有时有数据有时暂无数据"），
   *   这里失败或结果不完整时自动重试一次；
   * - 监管下架实时估值后部分基金 GSZ/GSZZL/GZTIME 为 null，
   *   此时回退展示单位净值(NAV)与净值日涨跌幅(NAVCHGRT)，保证列表始终有数据。
   */
  static async qryFundInfos(fundCodes: Array<string>): Promise<Array<any>> {
    const request = () =>
      Axios.get(
        `https://fundmobapi.eastmoney.com/FundMNewApi/FundMNFInfo?pageIndex=1&pageSize=${fundCodes.length}&plat=Android&appType=ttjj&product=EFund&Version=1&deviceid=${Math.random()
          .toString(36)
          .substring(2)}&Fcodes=${fundCodes.join(',')}`,
        {
          headers: randHeader(),
        }
      );

    const normalize = (datas: Array<any>): Array<any> => {
      const dataMap = new Map<string, any>();
      datas.forEach((item: any) => {
        if (item?.FCODE) {
          dataMap.set(String(item.FCODE), item);
        }
      });
      return fundCodes.map((fundCode) => {
        const item = dataMap.get(fundCode);
        if (!item) {
          // 接口无数据的基金，构造一个空数据用于展示，防止用户疑惑添加基金后不展示
          return {
            fundcode: fundCode,
            name: `${fundCode}暂无数据`,
            gszzl: '--',
            dwjz: '--',
            jzrq: '',
            gsz: '--',
            gztime: '',
          };
        }
        const hasEstimate = item.GSZ !== null && item.GSZ !== undefined && item.GSZ !== '--';
        return {
          fundcode: item.FCODE,
          name: item.SHORTNAME,
          gsz: hasEstimate ? item.GSZ : item.NAV,
          gztime: hasEstimate ? item.GZTIME : `${item.PDATE} 15:00`,
          gszzl: hasEstimate ? item.GSZZL : item.NAVCHGRT,
          dwjz: item.NAV,
          jzrq: item.PDATE,
        };
      });
    };

    // 最多尝试 2 次：网络错误或返回不完整（部分基金缺失）时重试一次
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const response = await request();
        const datas: Array<any> = response?.data?.Datas || [];
        if (attempt < 2 && (datas.length === 0 || datas.length < fundCodes.length)) {
          continue;
        }
        return normalize(datas);
      } catch (err) {
        if (attempt >= 2) {
          throw err;
        }
        console.error('qryFundInfos retry:', err);
      }
    }
    return [];
  }

  static async getRankFund(): Promise<Array<any>> {
    console.log('get ranking fund');
    const url = FUND_RANK_API;
    const response = await Axios.get(url, {
      headers: randHeader(),
    });
    const sIndex = response.data.indexOf(']({');
    const data = response.data.slice(sIndex + 2, -2);
    return JSON.parse(data).data || [];
  }
}

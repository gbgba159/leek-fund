// 支持的股票类型
export const STOCK_TYPE = ['sh', 'sz', 'bj', 'hk', 'gb', 'us'];

export enum SortType {
  NORMAL = 0, // 基金默认顺序
  ASC = 1, // 涨跌升序
  DESC = -1, // 涨跌降序
  AMOUNTASC = 2, // 持仓金额升序
  AMOUNTDESC = -2, // 持仓金额降序
}

export enum IconType {
  ARROW = 'arrow',
  ARROW1 = 'arrow1',
  FOOD1 = 'food1',
  FOOD2 = 'food2',
  FOOD3 = 'food3',
  ICON_FOOD = 'iconfood',
  NONE = 'none',
}

/** Tree Item Type */
export enum TreeItemType {
  /** 基金 */
  FUND = 'fund',
  /** 股票 */
  STOCK = 'stock',
  /** 币安 */
  BINANCE = 'binance',
  /** 外汇 */
  FOREX = 'forex',
}
export interface IAmount {
  name: string;
  price: number | string;
  amount: number;
  shares?: number; // 持仓份额，新增字段
  priceDate: string;
  earnings: number;
  unitPrice: number;
  earningPercent: number;
  yestEarnings?: number;
}

export interface FundInfo {
  percent: any;
  yestpercent?: string; // 净值涨跌幅度
  name: string;
  code: string;
  showLabel?: boolean;
  id?: string;
  contextValue?: string;
  symbol?: string;
  type?: string;
  yestclose?: string | number; // 昨日净值
  open?: string | number;
  highStop?: string | number;
  high?: string | number;
  lowStop?: string | number;
  low?: string | number;
  time?: string;
  updown?: string; // 涨跌值 price-yestclose
  unitPrice?: number; // 成本价格
  priceDate?: string; // 价格日期
  yestPriceDate?: string; // 最新净值更新日期
  price?: string; // 当前价格
  volume?: string; // 成交量
  amount?: string | number; // 成交额
  earnings?: number; // 盈亏
  earningPercent?: number; // 盈亏率
  afterPrice?: string; // 盘后价格
  afterPercent?: string; // 盘后涨跌幅
  isStop?: boolean; // 停牌
  t2?: boolean;
  isUpdated?: boolean;
  showEarnings?: boolean;
  isStock?: boolean;
  _itemType?: TreeItemType;
  spotBuyPrice?: number; // 现汇买入价
  cashBuyPrice?: number; // 现钞买入价
  spotSellPrice?: number; // 现汇卖出价
  cashSellPrice?: number; // 现钞卖出价
  conversionPrice?: number; // 中行折算价
  publishDateTime?: string; // 发布日期：年月日 时分秒
  publishTime?: string; // 发布时间：时分秒
  heldAmount?: number; // 持仓数
  heldPrice?: number; // 持仓价
  todayHeldPrice?: number; // 当日持仓价
  isSellOut?: boolean; // 是否清仓
  turnoverRate?: string; // 换手率(%)
  pe?: string; // 市盈率(TTM)
  floatMkt?: string; // 流通市值(亿)
  totalMkt?: string; // 总市值(亿)
  mainInflow?: string; // 主力净流入(亿)
  superInflow?: string; // 超大单净流入(亿)
  bigInflow?: string; // 大单净流入(亿)
  midInflow?: string; // 中单净流入(亿)
  smallInflow?: string; // 小单净流入(亿)
  industry?: string; // 行业归属
  weightedAvgPrice?: string; // 24h加权均价(Binance)
  openTime?: number; // 24h窗口开始(Binance)
  closeTime?: number; // 24h窗口结束(Binance)
  nav?: string; // 单位净值(基金)
  accNav?: string; // 累计净值(基金)
  navDate?: string; // 净值日期(基金)
  fundType?: string; // 基金类型
  fundScale?: string; // 基金规模(亿)
  stageList?: Array<{ title: string; syl: string; rank: string; sc: string }>; // 阶段涨幅+同类排名
}

export const defaultFundInfo: FundInfo = {
  id: '',
  name: '',
  percent: '',
  code: '',
  showLabel: true,
};

export enum StockCategory {
  A = 'A Stock',
  US = 'US Stock',
  HK = 'HK Stock',
  Future = 'CN Future',
  OverseaFuture = 'Oversea Future',
  NODATA = 'Not Support Stock',
}

export interface ProfitStatusBarInfo {
  fundProfit: number;
  fundProfitPercent: number;
  fundAmount: number;
  priceDate: string;
}

export type HeldData = {
  heldAmount?: number;
  heldPrice?: number;
  todayHeldPrice?: number;
  isSellOut?: boolean;
};

export type ForexData = {
  name: string;
  filter: ((code: string) => boolean) | RegExp;
  spotBuyPrice?: number; // 现汇买入价
  cashBuyPrice?: number; // 现钞买入价
  spotSellPrice?: number; // 现汇卖出价
  cashSellPrice?: number; // 现钞卖出价
  conversionPrice?: number; // 中行折算价
  publishDateTime?: string; // 发布日期：年月日 时分秒
  publishTime?: string; // 发布时间：时分秒
};

// 个股 AI 分析历史长度（A 股 / 港股）- 枚举与工具
export type AiStockHistoryRange = '1y' | '6m' | '3m' | '1m' | '1w';

export const AI_HISTORY_RANGE_LABEL: Record<AiStockHistoryRange, string> = {
  '1y': '1年',
  '6m': '6个月',
  '3m': '3个月',
  '1m': '1个月',
  '1w': '1周',
};

export function getAiHistoryRangeLabel(range: string): string {
  const key = range as AiStockHistoryRange;
  return AI_HISTORY_RANGE_LABEL[key] || AI_HISTORY_RANGE_LABEL['3m'];
}

export const AI_HISTORY_RANGE_OPTIONS: Array<{ value: AiStockHistoryRange; label: string }> = [
  { value: '1y', label: AI_HISTORY_RANGE_LABEL['1y'] },
  { value: '6m', label: AI_HISTORY_RANGE_LABEL['6m'] },
  { value: '3m', label: AI_HISTORY_RANGE_LABEL['3m'] },
  { value: '1m', label: AI_HISTORY_RANGE_LABEL['1m'] },
  { value: '1w', label: AI_HISTORY_RANGE_LABEL['1w'] },
];

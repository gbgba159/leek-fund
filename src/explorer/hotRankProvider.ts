import Axios from 'axios';
import { decode } from 'iconv-lite';
import {
  Event,
  EventEmitter,
  ExtensionContext,
  TreeDataProvider,
  TreeItem,
  TreeItemCollapsibleState,
  Uri,
} from 'vscode';
import { LeekTreeItem } from '../shared/leekTreeItem';
import { LeekFundConfig } from '../shared/leekConfig';
import { defaultFundInfo, TreeItemType } from '../shared/typed';
import { formatNumber, randHeader } from '../shared/utils';
import { fetchTurnoverRates } from '../utils/turnover';
import { buildRichTooltipMarkdown, KlinePeriod, refreshTooltipChart } from '../utils/kline';

const RANK_API = 'https://emappdata.eastmoney.com/stockrank/getAllCurrentList';
const SINA_HQ = 'https://hq.sinajs.cn/list=';
const BOARD_API = 'https://push2.eastmoney.com/api/qt/clist/get';
const CACHE_TTL = 5 * 60 * 1000;

type RankCategory = 'stock' | 'concept' | 'industry';

const CATEGORIES: Array<{ key: RankCategory; name: string }> = [
  { key: 'stock', name: '个股 · 热度排行' },
  { key: 'concept', name: '概念板块 · 涨跌幅' },
  { key: 'industry', name: '行业板块 · 涨跌幅' },
];

/**
 * 热门排行视图：手风琴三分类
 * - 个股：东财人气榜 Top50 + 新浪实时行情
 * - 概念/行业板块：东财板块涨跌幅排行（点击打开东财板块页）
 */
export class HotRankProvider implements TreeDataProvider<LeekTreeItem> {
  private _onDidChangeTreeData: EventEmitter<any> = new EventEmitter<any>();
  readonly onDidChangeTreeData: Event<any> = this._onDidChangeTreeData.event;
  private context: ExtensionContext;
  private cache: Map<RankCategory, { ts: number; items: Array<LeekTreeItem> }> = new Map();

  constructor(context: ExtensionContext) {
    this.context = context;
  }

  /** 强制刷新（标题栏按钮） */
  refresh(): any {
    this.cache.clear();
    this._onDidChangeTreeData.fire(undefined);
  }

  getChildren(element?: LeekTreeItem | undefined): Promise<Array<LeekTreeItem>> {
    if (!element) {
      // 手风琴根节点：三个分类
      return Promise.resolve(
        CATEGORIES.map(
          (cat) =>
            new LeekTreeItem(
              Object.assign({}, defaultFundInfo, {
                id: `hotrank_cat_${cat.key}`,
                name: cat.name,
                contextValue: 'hotRankCategory',
                code: cat.key,
              }),
              undefined,
              true
            )
        )
      );
    }
    const key = element.info.code as RankCategory;
    return this.fetchCategory(key);
  }

  private async fetchCategory(key: RankCategory): Promise<Array<LeekTreeItem>> {
    const cached = this.cache.get(key);
    if (cached && Date.now() - cached.ts < CACHE_TTL) {
      return cached.items;
    }
    let items: Array<LeekTreeItem> = [];
    try {
      if (key === 'stock') {
        items = await this.fetchStockRank();
      } else {
        items = await this.fetchBoards(key === 'concept' ? '3' : '2', key);
      }
      this.cache.set(key, { ts: Date.now(), items });
    } catch (err) {
      console.error(`fetch hot rank ${key} error:`, err);
    }
    return items;
  }

  /** 个股热度排行（东财人气榜 + 新浪实时行情 + 换手率） */
  private async fetchStockRank(): Promise<Array<LeekTreeItem>> {
    const resp = await Axios.post(
      RANK_API,
      {
        appId: 'appId01',
        globalId: '786e4c21-2dde-4dfd-a237-6a368a1deb77',
        marketType: '',
        pageNo: 1,
        pageSize: 50,
      },
      { headers: { ...randHeader(), 'Content-Type': 'application/json' } }
    );
    const rankList: Array<any> = resp?.data?.data || [];
    const sinaCodes = rankList
      .map((it) => (it.sc || '').toLowerCase())
      .filter(Boolean) as Array<string>;
    const quotes = await this.fetchQuotes(sinaCodes);
    const turnover = await fetchTurnoverRates(sinaCodes);
    return rankList
      .map((it, index) => {
        const code = sinaCodes[index];
        const q = quotes[code];
        if (!code || !q) {
          return undefined;
        }
        const percent = q.yestclose
          ? (((Number(q.price) - Number(q.yestclose)) / Number(q.yestclose)) * 100).toFixed(2)
          : '0';
        const updown = q.yestclose
          ? (Number(q.price) - Number(q.yestclose)).toFixed(2)
          : '';
        const treeItem = new LeekTreeItem(
          {
            id: `hotrank_${it.rk}_${code}`,
            code,
            name: q.name,
            price: q.price,
            percent,
            updown,
            yestclose: q.yestclose,
            open: q.open,
            high: q.high,
            low: q.low,
            volume: formatNumber(Number(q.volume), 2),
            amount: formatNumber(Number(q.amount), 2),
            turnoverRate: turnover.get(code),
            showLabel: true,
            isStock: true,
            type: code.slice(0, 2),
            symbol: code.slice(2),
            contextValue: 'aStock',
            _itemType: TreeItemType.STOCK,
          },
          this.context
        );
        // 第二列（label）以人气排名开头，名称本身保持干净
        treeItem.label = `${String(it.rk).padEnd(3, ' ')}${treeItem.label as string}`;
        return treeItem;
      })
      .filter(Boolean) as Array<LeekTreeItem>;
  }

  /** 概念/行业板块涨跌幅排行（东财 clist） */
  private async fetchBoards(type: string, key: RankCategory): Promise<Array<LeekTreeItem>> {
    const resp = await Axios.get(BOARD_API, {
      params: {
        pn: 1,
        pz: 50,
        po: 1,
        np: 1,
        fltt: 2,
        invt: 2,
        fid: 'f3',
        fs: `m:90+t:${type}`,
        fields: 'f2,f3,f12,f14,f104,f105',
      },
      headers: { ...randHeader(), Referer: 'https://quote.eastmoney.com/' },
    });
    const diff: Array<any> = resp?.data?.data?.diff || [];
    return diff
      .map((item: any) => {
        if (!item?.f12 || !item?.f14) {
          return undefined;
        }
        const percent = item.f3 !== undefined ? String(item.f3) : '0';
        const treeItem = new LeekTreeItem(
          {
            id: `hotrank_bk_${item.f12}`,
            code: item.f12,
            name: item.f14,
            price: item.f2,
            percent,
            showLabel: true,
            isStock: true,
            type: 'bk',
            symbol: item.f12,
            contextValue: 'hotRankBoard',
            _itemType: TreeItemType.STOCK,
          },
          this.context
        );
        // 板块行：覆盖 tooltip（详细版含K线图）与点击行为（打开东财板块行情页）
        if (LeekFundConfig.getConfig('leek-fund.tooltipStyle', 'rich') === 'rich') {
          const period = LeekFundConfig.getConfig('leek-fund.klinePeriod', 'min') as KlinePeriod;
          const boardInfo: any = {
            code: item.f12,
            name: item.f14,
            price: item.f2,
            percent,
            f104: item.f104,
            f105: item.f105,
          };
          treeItem.tooltip = buildRichTooltipMarkdown(boardInfo, period);
          void refreshTooltipChart((md) => {
            treeItem.tooltip = md;
          }, boardInfo, period);
        } else {
          treeItem.tooltip = `【板块行情】${item.f14}（${item.f12}）\n涨跌幅：${percent}%\n上涨：${item.f104 ?? '-'}家   下跌：${item.f105 ?? '-'}家\n点击打开东方财富板块行情页`;
        }
        treeItem.command = {
          title: item.f14,
          command: 'vscode.open',
          arguments: [Uri.parse(`https://quote.eastmoney.com/bk/${item.f12}.html`)],
        };
        return treeItem;
      })
      .filter(Boolean) as Array<LeekTreeItem>;
  }

  /** 新浪批量行情（GB18030 解码） */
  private async fetchQuotes(codes: Array<string>): Promise<Record<string, any>> {
    const result: Record<string, any> = {};
    if (!codes.length) {
      return result;
    }
    try {
      const resp = await Axios.get(`${SINA_HQ}${codes.join(',')}`, {
        responseType: 'arraybuffer',
        transformResponse: [
          (data) => decode(data, 'GB18030'),
        ],
        headers: { ...randHeader(), Referer: 'https://finance.sina.com.cn/' },
      });
      resp.data.split('";\n').forEach((row: string) => {
        const codeMatch = row.split('="')[0].split('var hq_str_')[1];
        const params = row.split('="')[1];
        if (!codeMatch || !params) {
          return;
        }
        const fields = params.split(',');
        if (fields.length < 7) {
          return;
        }
        result[codeMatch] = {
          name: fields[0],
          open: fields[1],
          yestclose: fields[2],
          price: fields[3],
          high: fields[4],
          low: fields[5],
          volume: fields[8],
          amount: fields[9],
        };
      });
    } catch (err) {
      console.error('fetch hot rank quotes error:', err);
    }
    return result;
  }

  getTreeItem(element: LeekTreeItem): TreeItem {
    if (element.isCategory) {
      const key = element.info.code as RankCategory;
      return {
        id: element.id,
        label: element.info.name,
        collapsibleState:
          key === 'stock'
            ? TreeItemCollapsibleState.Expanded
            : TreeItemCollapsibleState.Collapsed,
        contextValue: element.contextValue,
      };
    }
    return element;
  }

  getParent(): null {
    return null;
  }
}

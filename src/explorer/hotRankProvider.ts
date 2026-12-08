import Axios from 'axios';
import { decode } from 'iconv-lite';
import { Event, EventEmitter, ExtensionContext, TreeDataProvider } from 'vscode';
import { LeekTreeItem } from '../shared/leekTreeItem';
import { TreeItemType } from '../shared/typed';
import { formatNumber, randHeader } from '../shared/utils';
import { fetchTurnoverRates } from '../utils/turnover';

const RANK_API = 'https://emappdata.eastmoney.com/stockrank/getAllCurrentList';
const SINA_HQ = 'https://hq.sinajs.cn/list=';
const CACHE_TTL = 5 * 60 * 1000;

/**
 * 个股热门排行榜（东方财富人气榜 Top50，叠加新浪实时行情）
 */
export class HotRankProvider implements TreeDataProvider<LeekTreeItem> {
  private _onDidChangeTreeData: EventEmitter<any> = new EventEmitter<any>();
  readonly onDidChangeTreeData: Event<any> = this._onDidChangeTreeData.event;
  private context: ExtensionContext;
  private items: Array<LeekTreeItem> = [];
  private cacheTs = 0;

  constructor(context: ExtensionContext) {
    this.context = context;
  }

  /** 强制刷新（标题栏按钮） */
  refresh(): any {
    this.cacheTs = 0;
    this._onDidChangeTreeData.fire(undefined);
  }

  private async fetchData(): Promise<Array<LeekTreeItem>> {
    if (this.items.length && Date.now() - this.cacheTs < CACHE_TTL) {
      return this.items;
    }
    try {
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
      this.items = rankList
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
          // 第一列：涨跌图标（与股票视图一致）；第二列：以人气排名开头，名称本身不带序号
          treeItem.label = `${String(it.rk).padEnd(3, ' ')}${treeItem.label as string}`;
          return treeItem;
        })
        .filter(Boolean) as Array<LeekTreeItem>;
      this.cacheTs = Date.now();
    } catch (err) {
      console.error('fetch hot rank error:', err);
    }
    return this.items;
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

  getChildren(element?: LeekTreeItem | undefined): Promise<Array<LeekTreeItem>> {
    if (element) {
      return Promise.resolve([]);
    }
    return this.fetchData();
  }

  getTreeItem(element: LeekTreeItem): LeekTreeItem {
    return element;
  }

  getParent(): null {
    return null;
  }
}

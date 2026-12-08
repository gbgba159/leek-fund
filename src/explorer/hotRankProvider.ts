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
import { defaultFundInfo, TreeItemType } from '../shared/typed';
import { formatNumber, randHeader } from '../shared/utils';
import { fetchTurnoverRates } from '../utils/turnover';

const RANK_API = 'https://emappdata.eastmoney.com/stockrank/getAllCurrentList';
const SINA_HQ = 'https://hq.sinajs.cn/list=';
const BOARD_API = 'https://push2.eastmoney.com/api/qt/clist/get';
const CACHE_TTL = 5 * 60 * 1000;

/** 数值两位小数安全格式化（NaN/空 → '-'） */
const num2 = (v: any): string => {
  const n = Number(v);
  return Number.isFinite(n) ? n.toFixed(2) : '-';
};

/** 成交量/成交额格式化（股票视图同款：万/亿单位，NaN → '-'） */
const fmtAmount = (v: any): string => {
  const n = Number(v);
  return Number.isFinite(n) ? formatNumber(n, 2) : '-';
};

/** 东财涨停池 → 板块名 -> 涨停家数（hybk 行业板块名） */
async function fetchZTCounts(): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  try {
    const d = new Date();
    const date = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(
      d.getDate()
    ).padStart(2, '0')}`;
    const resp = await Axios.get('https://push2ex.eastmoney.com/getTopicZTPool', {
      params: {
        ut: '7eea3edcaed734bea9cbfc24409ed989',
        dpt: 'wz.ztzt',
        Pageindex: 0,
        pagesize: 1000,
        sort: 'fbt:asc',
        date,
      },
      headers: { ...randHeader(), Referer: 'https://quote.eastmoney.com/' },
      timeout: 8000,
    });
    const pool: Array<any> = resp?.data?.data?.pool || [];
    pool.forEach((s) => {
      const bk = s?.hybk;
      if (bk) {
        map.set(bk, (map.get(bk) || 0) + 1);
      }
    });
  } catch (err) {
    console.error('fetchZTCounts error:', err);
  }
  return map;
}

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
      { headers: { ...randHeader(), 'Content-Type': 'application/json' }, timeout: 8000 }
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
            price: num2(q.price),
            percent,
            updown: updown ? num2(updown) : '-',
            yestclose: q.yestclose,
            open: num2(q.open),
            high: num2(q.high),
            low: num2(q.low),
            volume: fmtAmount(q.volume),
            amount: fmtAmount(q.amount),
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

  /** 概念/行业板块涨跌幅排行：腾讯板块接口优先（拉3页×100本地按zdf排序），同花顺/东财回退 */
  private async fetchBoards(type: string, key: RankCategory): Promise<Array<LeekTreeItem>> {
    // 1) 腾讯板块排行（hy=行业 gn=概念，接口仅支持价格排序，本地按涨跌幅排序）
    try {
      const boardType = key === 'concept' ? 'gn' : 'hy';
      const all: Array<any> = [];
      for (let page = 0; page < 3; page++) {
        const resp = await Axios.get(
          'https://proxy.finance.qq.com/cgi/cgi-bin/rank/pt/getRank',
          {
            params: { board_type: boardType, sort_type: 'price', direct: 'down', offset: page * 100, count: 100 },
            headers: { ...randHeader(), Referer: 'https://gu.qq.com/' },
            timeout: 8000,
          }
        );
        const list: Array<any> = resp?.data?.data?.rank_list || [];
        all.push(...list);
        if (list.length < 100) break;
      }
      const items = this.buildBoardItemsFromTencent(all, key, await fetchZTCounts());
      if (items.length) {
        return items;
      }
    } catch (err) {
      console.error('fetch boards from tencent error:', err);
    }
    // 2) 同花顺回退
    try {
      // 同花顺 blockrank：48=行业，1975=概念
      const cate = key === 'concept' ? '1975' : '48';
      const resp = await Axios.get(
        `https://d.10jqka.com.cn/v4/blockrank/${cate}/199112/d1000/order/desc/ajax/1/free/1/`,
        { headers: { ...randHeader(), Referer: 'http://q.10jqka.com.cn/' }, timeout: 8000 }
      );
      let text: string = typeof resp.data === 'string' ? resp.data : JSON.stringify(resp.data);
      // 兼容 /*<script>*/(json) 包装
      const wrapped = text.match(/\((\{[\s\S]*\})\)/);
      if (wrapped) text = wrapped[1];
      const json = JSON.parse(text);
      const list: Array<any> = json?.data?.list || [];
      const items = list
        .slice(0, 50)
        .map((b: any, i: number) => {
          const code = String(b.code ?? '');
          const name = String(b.name ?? '');
          if (!code || !name) return undefined;
          const percent = String(b.pl ?? b.zdf ?? '0');
          const treeItem = new LeekTreeItem(
            {
              id: `hotrank_ths_${code}`,
              code,
              name,
              price: b.price ?? '',
              percent,
              showLabel: true,
              isStock: true,
              type: 'ths',
              symbol: code,
              contextValue: 'hotRankBoard',
              _itemType: TreeItemType.STOCK,
            },
            undefined
          );
          treeItem.label = `${String(i + 1).padEnd(3, ' ')}${treeItem.label as string}`;
          treeItem.tooltip = `【板块行情】${name}（${code}）\n涨跌幅：${percent}%\n数据来源：同花顺\n点击打开同花顺板块行情页`;
          treeItem.command = {
            title: name,
            command: 'vscode.open',
            arguments: [
              Uri.parse(
                key === 'concept'
                  ? `http://q.10jqka.com.cn/gn/detail/code/${code}/`
                  : `http://q.10jqka.com.cn/thshy/detail/code/${code}/`
              ),
            ],
          };
          return treeItem;
        })
        .filter(Boolean) as Array<LeekTreeItem>;
      if (items.length) return items;
    } catch (err) {
      console.error('fetch boards from 10jqka error:', err);
    }
    return this.fetchBoardsEM(type, key);
  }

  /** 概念/行业板块涨跌幅排行：同花顺优先，东财 clist（push2/push2delay 双源）回退 */
  /** 腾讯板块数据 → 行内条目（含换手率/领涨股/市值） */
  private buildBoardItemsFromTencent(
    all: Array<any>,
    key: RankCategory,
    ztCounts: Map<string, number>
  ): Array<LeekTreeItem> {
    return all
      .filter((b) => b?.name && b?.zdf !== undefined && b?.zdf !== null && b?.zdf !== '-')
      .sort((a, b) => Number(b.zdf) - Number(a.zdf))
      .slice(0, 50)
      .map((b, i) => {
        const code = String(b.code);
        const name = String(b.name);
        const percent = num2(b.zdf);
        const treeItem = new LeekTreeItem(
          {
            id: `hotrank_tx_${code}`,
            code,
            name,
            price: num2(b.zxj),
            percent,
            showLabel: true,
            isStock: true,
            type: 'tx',
            symbol: code,
            contextValue: 'hotRankBoard',
            _itemType: TreeItemType.STOCK,
          },
          undefined
        );
        treeItem.label = `${String(i + 1).padEnd(3, ' ')}${treeItem.label as string}`;
        const lzg = b.lzg ? `${b.lzg.name}(+${b.lzg.zdf}%)` : '-';
        const ztCount = ztCounts.get(name);
        treeItem.tooltip = `【板块行情】${name}（${code}）\n涨跌幅：${percent}%\n换手率：${num2(b.hsl)}%   流通市值：${num2(b.ltsz)}亿\n领涨股：${lzg}   涨停：${ztCount !== undefined ? `${ztCount}家` : '-'}\n点击打开腾讯行情页`;
        treeItem.command = {
          title: name,
          command: 'vscode.open',
          arguments: [Uri.parse(`https://gu.qq.com/${code}`)],
        };
        return treeItem;
      });
  }

  private async fetchBoardsEM(type: string, key: RankCategory): Promise<Array<LeekTreeItem>> {
    const params = {
      pn: 1,
      pz: 50,
      po: 1,
      np: 1,
      fltt: 2,
      invt: 2,
      fid: 'f3',
      fs: `m:90+t:${type}`,
      fields: 'f2,f3,f12,f14,f104,f105',
      ut: 'fa5fd1943c7b386f172d6893dbfba10b',
    };
    const headers = { ...randHeader(), Referer: 'https://quote.eastmoney.com/' };
    const hosts = ['https://push2.eastmoney.com', 'https://push2delay.eastmoney.com'];
    for (const host of hosts) {
      try {
        const resp = await Axios.get(`${host}/api/qt/clist/get`, { params, headers, timeout: 8000 });
        const diff: Array<any> = resp?.data?.data?.diff || [];
        if (diff.length) {
          return this.buildBoardItems(diff);
        }
      } catch (err) {
        console.error(`fetch boards ${host} error:`, err);
      }
    }
    return [];
  }

  private buildBoardItems(diff: Array<any>): Array<LeekTreeItem> {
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
        // 板块行：覆盖 tooltip 与点击行为（打开东财板块行情页）
        treeItem.tooltip = `【板块行情】${item.f14}（${item.f12}）\n涨跌幅：${percent}%\n上涨：${item.f104 ?? '-'}家   下跌：${item.f105 ?? '-'}家\n点击打开东方财富板块行情页`;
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
        timeout: 8000,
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

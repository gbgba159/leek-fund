import { join } from 'path';
import { ExtensionContext, TreeItem, TreeItemCollapsibleState } from 'vscode';
import globalState from '../globalState';
import { DEFAULT_LABEL_FORMAT } from './constant';
import { FundInfo, IconType, TreeItemType } from './typed';
import { formatLabelString, formatTreeText, toFixed } from './utils';

/**
 * 统一 A股个股信息浮窗模板（侧栏/状态栏/热门排行共用）
 */
export function buildStockInfoTooltip(info: any, updateTime?: string): string {
  const percent =
    info.percent !== undefined && info.percent !== ''
      ? Number(info.percent)
      : Number(info.yestclose)
        ? ((Number(info.price) - Number(info.yestclose)) / Number(info.yestclose)) * 100
        : 0;
  const pText = `${percent >= 0 ? '+' : '-'}${Math.abs(percent).toFixed(2)}`;
  return [
    `【今日行情】${info.name ?? ''}（${info.code ?? ''}）`,
    ` 涨跌：${info.updown ?? '-'}   百分比：${pText}%`,
    ` 最高：${info.high ?? '-'}   最低：${info.low ?? '-'}`,
    ` 今开：${info.open ?? '-'}   昨收：${info.yestclose ?? '-'}`,
    info.afterPrice ? ` 盘后：${info.afterPrice}   涨跌幅：${info.afterPercent}%` : '',
    info.heldAmount ? ` 成本：${info.heldPrice}   持仓：${info.heldAmount}` : '',
    ` 成交量：${info.volume ?? '-'}   成交额：${info.amount ?? '-'}   换手率：${info.turnoverRate ? `${info.turnoverRate}%` : '-'}`,
    info.industry ? ` 行业：${info.industry}` : '',
    info.pe ? ` 市盈率(TTM)：${info.pe}` : '',
    info.floatMkt || info.totalMkt
      ? ` 流通市值：${info.floatMkt ?? '-'}亿   总市值：${info.totalMkt ?? '-'}亿`
      : '',
    info.mainInflow || info.superInflow
      ? ` 主力净流入：${info.mainInflow ?? '-'}亿   超大单：${info.superInflow ?? '-'}亿`
      : '',
    info.bigInflow || info.midInflow
      ? ` 大单：${info.bigInflow ?? '-'}亿   中单：${info.midInflow ?? '-'}亿   小单：${info.smallInflow ?? '-'}亿`
      : '',
    updateTime ? ` 更新时间：${updateTime}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export class LeekTreeItem extends TreeItem {
  info: FundInfo;
  type: string | undefined;
  isCategory: boolean;
  contextValue: string | undefined;
  _itemType?: TreeItemType;
  /** 形如 "+1.23" 的涨跌幅文本，供 tooltip 组装复用 */
  private percentText: string = '';

  constructor(info: FundInfo, context: ExtensionContext | undefined, isCategory = false) {
    super('', TreeItemCollapsibleState.None);
    this.info = info;
    this.isCategory = isCategory;
    const {
      showLabel,
      isStock,
      name,
      code,
      type,
      symbol,
      percent,
      price,
      open,
      yestclose,
      high,
      low,
      updown,
      volume,
      amount = 0,
      earnings,
      // priceDate,
      time,
      afterPrice,
      afterPercent,
      isStop,
      t2,
      contextValue,
      _itemType,
      spotBuyPrice = 0,
      spotSellPrice = 0,
      cashBuyPrice = 0,
      cashSellPrice = 0,
      conversionPrice = 0,
      publishDateTime = '',
      heldAmount = 0,
      heldPrice = 0,
      turnoverRate = '',
    } = info;

    if (_itemType) {
      this._itemType = _itemType;
    } else {
      this._itemType = isStock ? TreeItemType.STOCK : TreeItemType.FUND;
    }

    const isStockItem = this._itemType === TreeItemType.STOCK;
    const isFundItem = this._itemType === TreeItemType.FUND;
    const isBinanceItem = this._itemType === TreeItemType.BINANCE;
    const isForex = this._itemType === TreeItemType.FOREX;

    this.type = type;
    this.contextValue = contextValue;
    let _percent: number | string = Math.abs(percent);
    if (isNaN(_percent)) {
      _percent = '--';
    } else {
      _percent = _percent.toFixed(2);
    }
    let icon = 'up';
    const grow = percent?.indexOf('-') === 0 ? false : true;
    const val = Math.abs(percent);
    if (grow) {
      if (IconType.ARROW === globalState.iconType) {
        icon = val >= 2 ? 'up' : 'up1';
      } else if (IconType.ARROW1 === globalState.iconType) {
        icon = val >= 2 ? 'up2' : 'up3';
      } else if (IconType.FOOD1 === globalState.iconType) {
        icon = 'meat2';
      } else if (IconType.FOOD2 === globalState.iconType) {
        icon = 'kabob';
      } else if (IconType.FOOD3 === globalState.iconType) {
        icon = 'wine';
      } else if (IconType.ICON_FOOD === globalState.iconType) {
        icon = '🍗';
      } else if (IconType.NONE === globalState.iconType) {
        icon = '';
      }
      _percent = '+' + _percent;
    } else {
      if (IconType.ARROW === globalState.iconType) {
        icon = val >= 2 ? 'down' : 'down1';
      } else if (IconType.ARROW1 === globalState.iconType) {
        icon = val >= 2 ? 'down2' : 'down3';
      } else if (IconType.FOOD1 === globalState.iconType) {
        icon = 'noodles';
      } else if (IconType.FOOD2 === globalState.iconType) {
        icon = 'bakeleek';
      } else if (IconType.FOOD3 === globalState.iconType) {
        icon = 'noodles';
      } else if (IconType.ICON_FOOD === globalState.iconType) {
        icon = '🍜';
      } else if (IconType.NONE === globalState.iconType) {
        icon = '';
      }
      _percent = '-' + _percent;
    }
    this.percentText = _percent;
    if (isStop) {
      icon = 'stop';
    }
    let iconPath: string | undefined = '';
    if (showLabel) {
      iconPath =
        globalState.iconType !== IconType.ICON_FOOD && globalState.iconType !== IconType.NONE
          ? context?.asAbsolutePath(join('resources', `${icon}.svg`))
          : icon;
    }
    const isIconPath = iconPath?.lastIndexOf('.svg') !== -1;
    if (isIconPath && type !== 'nodata') {
      this.iconPath = iconPath;
    }
    let text = '';

    if (showLabel) {
      /* `showLabel: true` */
      if (isStockItem) {
        const risePercent = isStop ? '停牌' : `${_percent}%`;
        if (type === 'nodata') {
          text = info.name;
        } else {
          /* text = `${!isIconPath ? iconPath : ''}${risePercent}${formatTreeText(
            price,
            15
          )}「${name}」`; */
          text = formatLabelString(
            globalState.labelFormat?.['sidebarStockLabelFormat'] ??
              DEFAULT_LABEL_FORMAT.sidebarStockLabelFormat,
            {
              ...info,
              icon: !isIconPath ? iconPath : '',
              percent: risePercent,
            }
          );
        }
      } else if (isFundItem) {
        /* text =
          `${!isIconPath ? iconPath : ''}${formatTreeText(`${_percent}%`)}「${name}」${
            t2 || !(globalState.showEarnings && amount > 0)
              ? ''
              : `(${grow ? '盈' : '亏'}：${grow ? '+' : ''}${earnings})`
          }` + `${t2 ? `(${time})` : ''}`; */
        text = formatLabelString(
          globalState.labelFormat?.['sidebarFundLabelFormat'] ??
            DEFAULT_LABEL_FORMAT.sidebarFundLabelFormat,
          {
            ...info,
            icon: !isIconPath ? iconPath : '',
            percent: `${_percent}%`,
            earnings:
              t2 || !(globalState.showEarnings && Number(amount) > 0)
                ? ''
                : `(${grow ? '盈' : '亏'}：${grow ? '+' : ''}${earnings})`,
            time: t2 && time ? `(${time})` : '',
          }
        );
        // ${earningPercent !== 0 ? '，率：' + earningPercent + '%' : ''}
      } else if (isBinanceItem) {
        text = formatLabelString(
          globalState.labelFormat?.['sidebarBinanceLabelFormat'] ??
            DEFAULT_LABEL_FORMAT.sidebarBinanceLabelFormat,
          {
            ...info,
            icon: !isIconPath ? iconPath : '',
            percent: `${_percent}%`,
          }
        );
      } else if (isForex) {
        text = formatLabelString(
          globalState.labelFormat?.['sidebarForexLabelFormat'] ??
            DEFAULT_LABEL_FORMAT.sidebarForexLabelFormat,
          {
            ...info,
          }
        );
      }
    } else {
      /* `showLabel: false` */
      text = isStockItem
        ? `${formatTreeText(`${_percent}%`, 11)}${formatTreeText(price, 15)} 「${code}」`
        : `${formatTreeText(`${_percent}%`)}「${code}」`;
    }
    if (heldAmount && globalState.stockHeldTipShow) {
      this.label = {
        label: text,
        highlights: [[0, text.length]],
      };
      this.description = '（持仓）';
    } else {
      this.label = text;
    }
    this.id = info.id || code;
    if (isStockItem || isFundItem || isBinanceItem) {
      let typeAndSymbol = `${type}${symbol}`;
      const isFuture = /nf_/.test(code) || /hf_/.test(code);
      if (isFuture) {
        typeAndSymbol = code;
      }
      this.command = {
        title: name, // 标题
        command: isStockItem
          ? 'leekfund-private.stockItemClick'
          : isBinanceItem
          ? 'leekfund-private.binanceItemClick'
          : 'leekfund-private.fundItemClick', // 命令 ID
        arguments: [
          isStockItem ? '0' + symbol : code, // 基金/股票编码
          name, // 基金/股票名称
          text,
          typeAndSymbol,
        ],
      };
      if (type === 'nodata') {
        this.command.command = '';
      }
    }

    this.buildTooltip();
  }

  /**
   * 组装 tooltip；换手率等增强信息在构造后异步填充，
   * 填充完成后再调用本方法即可刷新悬浮内容
   */
  buildTooltip(): void {
    const info: any = this.info;
    const isStockItem = this._itemType === TreeItemType.STOCK;
    const isBinanceItem = this._itemType === TreeItemType.BINANCE;
    const isForex = this._itemType === TreeItemType.FOREX;
    if (isStockItem) {
      const labelText = !info.showLabel ? info.name : '';
      const code = info.code || '';
      const isFuture = /nf_/.test(code) || /hf_/.test(code);
      // type字段：国内期货前缀 `nf_` 。股票的 type 是交易所 (sz,sh,bj)
      const typeText = info.type;
      const symbolText = isFuture ? info.name : info.symbol;
      if (info.type === 'nodata') {
        this.tooltip = '接口不支持，右键删除关注';
      } else if (isFuture) {
        this.tooltip = `【今日行情】${info.name} ${code}\n 涨跌：${info.updown}   百分比：${this.percentText}%\n 最高：${info.high}   最低：${info.low}\n 今开：${info.open}   昨结：${info.yestclose}\n 成交量：${info.volume}   成交额：${info.amount}`;
      } else {
        this.tooltip = buildStockInfoTooltip(info);
      }
    } else if (isBinanceItem) {
      const fmtTime = (t: any) => {
        const n = Number(t);
        return Number.isFinite(n) && n > 0
          ? new Date(n).toLocaleString('zh-CN', { hour12: false })
          : '-';
      };
      this.tooltip = `【今日行情】${info.name}\n 涨跌：${info.updown}   百分比：${this.percentText}%\n 最高：${info.high}   最低：${info.low}\n 今开：${info.open}   昨收：${info.yestclose}\n 成交量：${info.volume}   成交额：${info.amount}\n 24h加权均价：${info.weightedAvgPrice ?? '-'}\n 24h窗口：${fmtTime(info.openTime)} ~ ${fmtTime(info.closeTime)}`;
    } else if (isForex) {
      this.tooltip = `现汇买入价：${info.spotBuyPrice}\n现钞买入价：${info.cashBuyPrice}\n现汇卖出价：${info.spotSellPrice}\n现钞卖出价：${info.cashSellPrice}\n中行折算价：${info.conversionPrice}\n发布日期：${info.publishDateTime}`;
    } else {
      if (info.fundType || info.stageList) {
        // 基金增强浮窗
        const lines = [`「${info.name}」(${info.code})`];
        if (info.nav) {
          lines.push(` 单位净值：${info.nav}   累计净值：${info.accNav ?? '-'}   日期：${info.navDate ?? '-'}`);
        }
        lines.push(
          info.fundScale
            ? ` 基金类型：${info.fundType ?? '-'}   规模：${info.fundScale}亿`
            : ` 基金类型：${info.fundType ?? '-'}`
        );
        const stages: Array<any> = info.stageList || [];
        if (stages.length) {
          lines.push(` ${stages.map((s) => `${s.title}：${s.syl}%`).join('  ')}`);
          lines.push(` ${stages.map((s) => `${s.title}排名：${s.rank}/${s.sc}`).join('  ')}`);
        }
        this.tooltip = lines.join('\n');
      } else {
        this.tooltip = `「${info.name}」(${info.code})`;
      }
    }
  }
}

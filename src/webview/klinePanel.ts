import * as Buffer from 'buffer';
import { ViewColumn } from 'vscode';
import { KlinePeriod, PERIOD_LABELS, getKlineSvg } from '../utils/kline';
import ReusedWebviewPanel from './ReusedWebviewPanel';

/**
 * 交互式 K 线面板：周期切换（分时/5/10/30/日/周/月/年），主图 MA + MACD/成交额副图
 *
 * 关键实现：webview.html 只在面板首次创建时设置一次。
 * 每次打开都重新赋值 html 会触发 service worker 重复注册，
 * 导致偶发 "Could not register service worker: InvalidStateError"。
 * 后续打开仅通过 postMessage 更新数据与标的。
 */
export default function openKlinePanel(code: string, name: string, yestclose: number): void {
  const panel = ReusedWebviewPanel.create('guanlanKlinePanel', `K线 · ${name}`, ViewColumn.One, {
    enableScripts: true,
    retainContextWhenHidden: true,
  });
  const state: any = panel as any;

  if (!state._glInited) {
    state._glInited = true;
    state._glCode = code;
    state._glPeriod = 'min';
    const tabs = PERIOD_LABELS.map(
      (p) => `<button data-p="${p.key}" class="${p.key === 'min' ? 'active' : ''}">${p.label}</button>`
    ).join('');
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
      body{background:#1e1e1e;color:#ddd;font-family:sans-serif;margin:0;padding:10px}
      .tabs button{background:#333;color:#ddd;border:none;padding:6px 14px;margin-right:4px;border-radius:4px;cursor:pointer;font-size:13px}
      .tabs button.active{background:#0e639c}
      #chart{margin-top:8px;text-align:center} img{max-width:100%}
      #err{color:#e05252;text-align:center;padding:16px}
    </style></head><body>
    <div class="tabs" id="tabs">${tabs}</div>
    <div id="chart">加载中…</div>
    <script>
      const vscode = acquireVsCodeApi();
      const tabsEl = document.getElementById('tabs');
      const setActive = (p) => {
        tabsEl.querySelectorAll('button').forEach((x) => x.classList.toggle('active', x.dataset.p === p));
      };
      tabsEl.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        vscode.postMessage({ period: b.dataset.p });
      });
      window.addEventListener('message', (e) => {
        const d = e.data;
        if (d.activePeriod) setActive(d.activePeriod);
        document.getElementById('chart').innerHTML = d.img ? '<img src="' + d.img + '">' : '<div id="err">' + (d.err || '加载失败') + '</div>';
      });
      vscode.postMessage({ period: 'min' });
    </script></body></html>`;
    // 延迟设置 html，规避首次创建时 service worker 注册竞态
    setTimeout(() => {
      panel.webview.html = html;
    }, 60);
    panel.webview.onDidReceiveMessage((m) => {
      state._glPeriod = m.period;
      void send(panel, m.period);
    });
  }

  // 每次打开更新目标标的与名称
  state._glCode = code;
  state._glYc = yestclose;
  panel.webview.postMessage({ activePeriod: state._glPeriod });

  async function send(p: any, currentPanel: any): Promise<void> {
    const st: any = currentPanel;
    const myPeriod = p;
    const svg = await getKlineSvg(st._glCode, p as KlinePeriod, Number(st._glYc || 0));
    if (st._glPeriod !== myPeriod) return;
    currentPanel.webview.postMessage({
      img: svg ? `data:image/svg+xml;base64,${Buffer.Buffer.from(svg).toString('base64')}` : '',
      err: svg ? '' : 'K线数据加载失败（检查网络后重试）',
      activePeriod: p,
    });
  }

  function sendCurrent(currentPanel: any): void {
    void send(state._glPeriod, currentPanel);
  }
  sendCurrent(panel);
}
